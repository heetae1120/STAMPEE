import {publicProviderApproved,stagingSocialApproved} from '../activation.mjs';
import * as oauth from 'oauth4webapi';
import {callbacks} from '../providers.mjs';
import {choice,requireThat} from '../validation.mjs';
import {random,forbidden,oneRow} from './security.mjs';
import {kakaoOwner,ownerCheckEnabled,ownerTrialEnabled} from './kakao-owner.mjs';
import {kakaoTrial} from './kakao-trial.mjs';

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

export function social(c,e,sec,mock,trialMock=false){
  if(mock&&(c.hosted||c.mode!=='test'||!/^http:\/\/127\.0\.0\.1:\d+$/.test(mock)))throw Error('Invalid mock');
  if(trialMock&&!mock)throw Error('Private fixture requires loopback OAuth');
  const trialEnabled=mock?trialMock:ownerTrialEnabled(c,e);
  const configured={};
  let testClient;
  for(const [name,[issuer,authorize,token,profile]] of Object.entries(endpoints)){
    const prefix=name.toUpperCase();
    const id=e[prefix+'_CLIENT_ID'],secret=e[prefix+'_CLIENT_SECRET'];
    const enabled=!trialEnabled&&(mock||publicProviderApproved(c,e,name)||stagingSocialApproved(c,e,name)&&id&&secret);
    const diagnostic=name==='kakao'&&(mock||ownerCheckEnabled(c,e));
    if(!enabled&&!diagnostic)continue;
    const settings={
      as:{issuer:mock||issuer,authorization_endpoint:(mock||issuer)+authorize,token_endpoint:(mock||issuer)+token},
      client:{client_id:mock?name:id},secret:mock?random():secret,profile:mock?mock+'/'+name:profile,
      redirect:c.origin+callbacks[name],pkce:!!mock||name==='kakao'||e.NAVER_PKCE==='true'
    };
    if(enabled)configured[name]=settings;
    if(diagnostic)testClient=settings;
  }
  function provider(name){
    choice(name,'provider',['naver','kakao']);
    requireThat(configured[name],'소셜 로그인 설정이 필요해요.',503,'NOT_CONFIGURED');
    return configured[name];
  }
  async function start(tx,res,name,s,settings,flow){
    const {as,client,redirect,pkce}=settings;
    const state=(flow?.prefix??'')+oauth.generateRandomState(),browser=random(),verifier=oauth.generateRandomCodeVerifier();
    const url=new URL(as.authorization_endpoint);
    url.search=new URLSearchParams({response_type:'code',client_id:client.client_id,redirect_uri:redirect,state});
    if(flow||s){
      if(name==='kakao')url.searchParams.set('prompt','login');
      else url.searchParams.set('auth_type','reauthenticate');
    }
    if(pkce){
      url.searchParams.set('code_challenge_method','S256');
      url.searchParams.set('code_challenge',await oauth.calculatePKCECodeChallenge(verifier));
    }
    await tx.query(`INSERT INTO oauth_flows(digest,browser,provider,session_id,verifier,expires_at,link_account)
      VALUES($1,$2,$3,$4,$5,now()+interval '5 minutes',$6)`,
      [sec.digest(state),sec.digest(browser),flow?.provider??name,s?.sid,pkce?sec.encrypt(state,verifier):null,!!flow?.link]);
    sec.set(res,flow?.cookie??'flow',browser,300);
    return {url:url.href};
  }
  const begin=(tx,res,name,s,link=false)=>start(tx,res,name,s,provider(name),link?{link:true}:null);
  async function exchange(db,req,url,name){
    const settings=provider(name);
    forbidden(url.origin+url.pathname===settings.redirect && url.searchParams.getAll('state').length===1);
    const state=url.searchParams.get('state');
    forbidden(/^[A-Za-z0-9_-]{20,128}$/.test(state));
    // Commit deletion even on denial, malformed upstream responses or timeout.
    const flow=await oneRow(db,`DELETE FROM oauth_flows WHERE digest=$1 AND browser=$2 AND provider=$3
      AND subject IS NULL AND expires_at>now() RETURNING *`,[sec.digest(state),sec.digest(sec.read(req,'flow')),name]);
    forbidden(flow);
    const codes=url.searchParams.getAll('code');
    if(codes.length){
      forbidden(codes.length===1&&codes[0].length>0&&codes[0].length<=2048&&!url.searchParams.has('error'));
      // A second browser or a new state must not redeem a previously seen code.
      forbidden(await oneRow(db,`INSERT INTO auth_limits(digest,until_at,attempts)
        VALUES ($1,now()+interval '15 minutes',1) ON CONFLICT DO NOTHING RETURNING attempts`,
        [sec.digest('oauth-code:'+name+':'+codes[0])]));
    }
    const result=await token(settings,url,name,flow);
    const subject=await readSubject(settings,name,result);
    return {provider:name,subject,session:flow.session_id,link:flow.link_account};
  }
  const options=()=>({[oauth.allowInsecureRequests]:!!mock,signal:AbortSignal.timeout(7000)});
  async function token({as,client,redirect,secret},url,name,flow){
    const state=url.searchParams.get('state');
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
    const response=await oauth.authorizationCodeGrantRequest(as,client,oauth.ClientSecretPost(secret),params,redirect,
      flow.verifier?sec.decrypt(state,flow.verifier):oauth.nopkce,
      {...options(),additionalParameters:name==='naver'?{state}:{}});
    return oauth.processAuthorizationCodeResponse(as,client,response);
  }
  async function readSubject({profile},name,result){
    forbidden(result.token_type==='bearer'&&!result.id_token);
    const endpoint=new URL(profile);
    // The user ID is always returned. Do not request email, phone or profile data.
    if(name==='kakao')endpoint.searchParams.set('property_keys',JSON.stringify(['has_signed_up']));
    const headers=name==='kakao'?{'content-type':'application/x-www-form-urlencoded;charset=utf-8'}:undefined;
    const resource=await oauth.protectedResourceRequest(result.access_token,'GET',endpoint,headers,undefined,options());
    forbidden(resource.status===200&&resource.headers.get('content-type')?.includes('application/json'));
    if(name==='kakao')return kakaoSubject(await resource.text());
    const body=await resource.json();
    forbidden(body?.resultcode==='00'&&typeof body.response?.id==='string'&&/^[\w=-]{1,255}$/.test(body.response.id));
    return body.response.id;
  }
  // Isolated client, never available to anonymous login or account linking.
  // The diagnostic ignores the result. The trial retains only a keyed value.
  async function verifyPrivate(url,flow,report){
    const result=await token(testClient,url,'kakao',flow);
    let subject;
    try{
      subject=await readSubject(testClient,'kakao',result);
    }finally{
      report.cleanupFailed=true;
      try{
        const logout=new URL('/v1/user/logout',testClient.profile);
        const response=await oauth.protectedResourceRequest(result.access_token,'POST',logout,undefined,undefined,
          {...options(),signal:AbortSignal.timeout(4000)});
        if(response.status===200&&response.headers.get('content-type')?.includes('application/json')){
          const revoked=kakaoSubject(await response.text());
          report.cleanupFailed=!!subject&&subject!==revoked;
        }else await response.body?.cancel();
      }catch{ /* The result explicitly reports an unconfirmed token revocation. */ }
    }
    return subject;
  }
  const privateStart=(tx,res,s,flow)=>start(tx,res,'kakao',s,testClient,flow);
  const owner=kakaoOwner(sec,testClient?.redirect,
    (tx,res,s)=>privateStart(tx,res,s,{prefix:'kt.',provider:'kakao_test',cookie:'kakao_flow'}),verifyPrivate);
  // Only a loopback fixture can create a trial identity. Hosted callbacks are for returning owners.
  const trial=kakaoTrial(sec,trialEnabled?testClient:undefined,owner,privateStart,verifyPrivate,
    c.hosted || e.KAKAO_EXISTING_ONLY==='true');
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
  return {enabled:Object.keys(configured),begin,exchange,hold,pending,cancel,link,owner,trial};
}
