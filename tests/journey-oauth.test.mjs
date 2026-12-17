import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import * as oauth from 'oauth4webapi';
import {callbacks} from '../server/providers.mjs';
import {journeyTarget} from '../server/journey.mjs';
import {checkHost,journey} from '../scripts/journey.mjs';
import {journeyOAuth} from '../scripts/journey-oauth.mjs';

const j=journeyTarget('journey');
const secret=randomBytes(32).toString('hex');
const env={APP_ENV:'test',PORT:String(j.port),STAMPY_JOURNEY:'journey',LAB_PASSWORD:secret,
  DATABASE_URL:`postgresql://postgres:${secret}@127.0.0.1:${j.pg}/stampy_test_journey`,
  AUTH_PROVIDER:'supabase',SUPABASE_AUTH_URL:j.authUrl,EMAIL_PROVIDER:'outbox',
  PAYMENT_MODE:'MOCK',PAYMENT_PROVIDER:'mock',PAYMENT_ENABLED:'true'};

test('manual social simulator refuses non-journey environments and external credentials',async()=>{
  await assert.rejects(journey({qa:true,social:true}));
  for(const key of ['NAVER_CLIENT_SECRET','KAKAO_CLIENT_ID']){
    assert.throws(()=>checkHost({[key]:'external'}));
    await assert.rejects(journeyOAuth({...env,[key]:'external'}));
  }
  for(const replacement of [{STAMPY_JOURNEY:''},{APP_ENV:'production'},{APP_ENV:'staging'},{APP_BASE_URL:'https://example.invalid'},
      {PORT:'3501'},{SUPABASE_AUTH_URL:'https://example.invalid'}])
    await assert.rejects(journeyOAuth({...env,...replacement}));
});

async function attempt(origin,name){
  const prefix=name==='kakao'?'/oauth':'/oauth2.0';
  const as={issuer:origin,authorization_endpoint:origin+prefix+'/authorize',token_endpoint:origin+prefix+'/token'};
  const client={client_id:name};
  const state=oauth.generateRandomState(),verifier=oauth.generateRandomCodeVerifier();
  const redirect=j.origin+callbacks[name];
  const authorize=new URL(as.authorization_endpoint);
  authorize.search=new URLSearchParams({...client,response_type:'code',state,redirect_uri:redirect,
    code_challenge_method:'S256',code_challenge:await oauth.calculatePKCECodeChallenge(verifier)});
  const screen=await fetch(authorize);
  assert.equal(screen.status,200);
  assert.equal(screen.headers.get('cache-control'),'no-store');
  const html=await screen.text();
  assert.match(html,/LOCAL TEST/);
  const ticket=html.match(/name="ticket" value="([\w-]+)"/)?.[1];
  assert.ok(ticket);
  const consent=(person,decision='allow',from=origin)=>fetch(origin+'/consent',{redirect:'manual',method:'POST',
    headers:{Origin:from},body:new URLSearchParams({person,decision,ticket})});
  const options={[oauth.allowInsecureRequests]:true};
  const exchange=(callback,proof=verifier)=>oauth.authorizationCodeGrantRequest(as,client,
    oauth.ClientSecretPost(secret),oauth.validateAuthResponse(as,client,callback,state),redirect,proof,
    {...options,additionalParameters:name==='naver'?{state}:{}});
  const profile=access=>oauth.protectedResourceRequest(access,'GET',new URL(origin+'/'+name),undefined,undefined,options);
  return {authorize,state,consent,exchange,profile};
}

for(const name of ['kakao','naver'])test('journey '+name+' · user choice, PKCE and stable local identity',async t=>{
  const mock=await journeyOAuth(env);
  t.after(mock.close);
  const chosen=async person=>{
    const {consent,state,exchange,profile}=await attempt(mock.origin,name);
    const result=await consent(person);
    assert.equal(result.status,303);
    const callback=new URL(result.headers.get('location'));
    assert.equal(callback.origin+callback.pathname,j.origin+callbacks[name]);
    assert.equal(callback.searchParams.get('state'),state);
    assert.equal((await consent(person)).status,400);
    const proof=await exchange(callback);
    assert.equal(proof.status,200);
    assert.equal((await exchange(callback)).status,400);
    const {access_token}=await proof.json();
    const identity=await (await profile(access_token)).json();
    assert.equal((await profile(access_token)).status,400);
    return name==='kakao'?identity.id:identity.response.id;
  };
  const first=await chosen('1');
  assert.equal(first,await chosen('1'));
  assert.notEqual(first,await chosen('2'));
  const invalid=await attempt(mock.origin,name);
  const redirect=new URL((await invalid.consent('1')).headers.get('location'));
  assert.equal((await invalid.exchange(redirect,oauth.generateRandomCodeVerifier())).status,400);
});

test('manual preview rejects foreign origins and callbacks, supports explicit cancellation',async t=>{
  const mock=await journeyOAuth(env);
  t.after(mock.close);
  const {authorize,consent}=await attempt(mock.origin,'kakao');
  authorize.searchParams.set('redirect_uri','https://example.invalid');
  assert.equal((await fetch(authorize)).status,400);
  assert.equal((await consent('1','allow','https://example.invalid')).status,400);
  const cancelled=await consent('','cancel');
  const callback=new URL(cancelled.headers.get('location'));
  assert.equal(callback.searchParams.get('error'),'access_denied');
  assert.equal(callback.searchParams.has('code'),false);
  assert.equal((await consent('1')).status,400);
});
