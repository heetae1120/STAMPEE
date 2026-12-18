import {stagingSocialApproved} from '../activation.mjs';
import * as oauth from 'oauth4webapi';
import {callbacks} from '../providers.mjs';
import {choice,requireThat} from '../validation.mjs';
import {random,forbidden,oneRow} from './security.mjs';

const endpoints={
  kakao:['https://kauth.kakao.com','/oauth/authorize','/oauth/token','https://kapi.kakao.com/v2/user/me'],
  naver:['https://nid.naver.com','/oauth2.0/authorize','/oauth2.0/token','https://openapi.naver.com/v1/nid/me']
};

// Kakao's member number is a JSON Long. Use the original digits so two
// adjacent IDs above Number.MAX_SAFE_INTEGER can never resolve to one account.
function kakaoSubject(text){
  const profile=JSON.parse(text,(key,value,context)=>{
    if(key==='id'&&typeof value==='number'&&/^[1-9]\d{0,18}$/.test(context.source))
      return BigInt(context.source);
    return value;
  });
  forbidden(typeof profile?.id==='bigint'&&profile.id<=9223372036854775807n);
  // Automatic linking omits this field. Manual linking may still be pending.
  forbidden(!Object.hasOwn(profile,'has_signed_up')||profile.has_signed_up===true);
  return String(profile.id);
}

export function social(c,e,sec,mock){
  if(mock&&(c.hosted||c.mode!=='test'||!/^http:\/\/127\.0\.0\.1:\d+$/.test(mock)))throw Error('Invalid mock');
  const configured={};
  for(const [name,[issuer,authorize,token,profile]] of Object.entries(endpoints)){
    const prefix=name.toUpperCase();
    const id=e[prefix+'_CLIENT_ID'],secret=e[prefix+'_CLIENT_SECRET'];
    if(mock||stagingSocialApproved(c,e,name)&&id&&secret)configured[name]={
      as:{issuer:mock||issuer,authorization_endpoint:(mock||issuer)+authorize,token_endpoint:(mock||issuer)+token},
      client:{client_id:mock?name:id},secret:mock?random():secret,profile:mock?mock+'/'+name:profile,
      redirect:c.origin+callbacks[name],pkce:!!mock||name==='kakao'||e.NAVER_PKCE==='true'
    };
  }
  function provider(name){
    choice(name,'provider',['naver','kakao']);
    requireThat(configured[name],'소셜 로그인 설정이 필요해요.',503,'NOT_CONFIGURED');
    return configured[name];
  }
  async function begin(tx,res,name,s){
    const {as,client,redirect,pkce}=provider(name);
    const state=oauth.generateRandomState(),browser=random(),verifier=oauth.generateRandomCodeVerifier();
    const url=new URL(as.authorization_endpoint);
    url.search=new URLSearchParams({response_type:'code',client_id:client.client_id,redirect_uri:redirect,state});
    if(s?.social_verified_at){
      if(name==='kakao')url.searchParams.set('prompt','login');
      else url.searchParams.set('auth_type','reauthenticate');
    }
    if(pkce){
      url.searchParams.set('code_challenge_method','S256');
      url.searchParams.set('code_challenge',await oauth.calculatePKCECodeChallenge(verifier));
    }
    await tx.query(`INSERT INTO oauth_flows(digest,browser,provider,session_id,verifier,expires_at)
      VALUES($1,$2,$3,$4,$5,now()+interval '5 minutes')`,
      [sec.digest(state),sec.digest(browser),name,s?.sid,pkce?sec.encrypt(state,verifier):null]);
    sec.set(res,'flow',browser,300);
    return {url:url.href};
  }
  async function exchange(db,req,url,name){
    const {as,client,redirect,secret,profile}=provider(name);
    forbidden(url.origin+url.pathname===redirect && url.searchParams.getAll('state').length===1);
    const state=url.searchParams.get('state');
    // Commit deletion even on denial, malformed upstream responses or timeout.
    const flow=await oneRow(db,`DELETE FROM oauth_flows WHERE digest=$1 AND browser=$2 AND provider=$3
      AND subject IS NULL AND expires_at>now() RETURNING *`,[sec.digest(state),sec.digest(sec.read(req,'flow')),name]);
    forbidden(flow);
    // Report a cancellation only after matching state, browser and provider.
    // A mixed code/error callback or a replay remains a generic failure.
    let params;
    try{
      params=oauth.validateAuthResponse(as,client,url,state);
    }catch(error){
      if(error instanceof oauth.AuthorizationResponseError&&error.error==='access_denied'&&url.searchParams.getAll('error').length===1&&
         !['code','access_token','id_token','token'].some(k=>url.searchParams.has(k)))
        throw Object.assign(new Error('OAuth cancelled'),{code:'SOCIAL_CANCELLED'});
      throw error;
    }
    forbidden(params.getAll('code').length===1&&params.get('code')&&!params.has('access_token'));
    const options=()=>({[oauth.allowInsecureRequests]:!!mock,signal:AbortSignal.timeout(7000)});
    const response=await oauth.authorizationCodeGrantRequest(as,client,oauth.ClientSecretPost(secret),params,redirect,
      flow.verifier?sec.decrypt(state,flow.verifier):oauth.nopkce,
      {...options(),additionalParameters:name==='naver'?{state}:{}});
    const result=await oauth.processAuthorizationCodeResponse(as,client,response);
    forbidden(result.token_type==='bearer'&&!result.id_token);
    const endpoint=new URL(profile);
    // The user ID is always returned. Do not request email, phone or profile data.
    if(name==='kakao')endpoint.searchParams.set('property_keys',JSON.stringify(['has_signed_up']));
    const headers=name==='kakao'?{'content-type':'application/x-www-form-urlencoded;charset=utf-8'}:undefined;
    const resource=await oauth.protectedResourceRequest(result.access_token,'GET',endpoint,headers,undefined,options());
    forbidden(resource.status===200&&resource.headers.get('content-type')?.includes('application/json'));
    if(name==='kakao')return {provider:name,subject:kakaoSubject(await resource.text()),session:flow.session_id};
    const body=await resource.json();
    forbidden(body?.resultcode==='00'&&typeof body.response?.id==='string'&&/^[\w=-]{1,255}$/.test(body.response.id));
    return {provider:name,subject:body.response.id,session:flow.session_id};
  }
  async function hold(tx,res,identity){
    const ticket=random();
    await tx.query(`INSERT INTO oauth_flows(digest,browser,provider,subject,expires_at)
      VALUES($1,$1,$2,$3,now()+interval '10 minutes')`,[sec.digest(ticket),identity.provider,identity.subject]);
    sec.set(res,'flow',ticket,600);
  }
  async function pending(tx,req,consume=false){
    const ticket=await oneRow(tx,(consume?'DELETE':'SELECT provider')+
      ' FROM oauth_flows WHERE digest=$1 AND subject IS NOT NULL AND expires_at>now()'+(consume?' RETURNING provider,subject':''),
      [sec.digest(sec.read(req,'flow'))]);
    // A pending registration cannot outlive the provider's approval.
    return configured[ticket?.provider]?ticket:undefined;
  }
  async function cancel(tx,req,res){
    const browser=sec.read(req,'flow');
    if(browser)await tx.query('DELETE FROM oauth_flows WHERE browser=$1',[sec.digest(browser)]);
    sec.set(res,'flow');
    return {ok:true};
  }
  async function link(tx,id,{provider,subject}){
    const added=await oneRow(tx,'INSERT INTO social_identities(provider,subject,account_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING provider',[provider,subject,id]);
    requireThat(added,'이미 연결된 계정이에요.',409,'LINKED');
  }
  return {enabled:Object.keys(configured),begin,exchange,hold,pending,cancel,link};
}
