import test from 'node:test';
import assert from 'node:assert/strict';
import {checkWindow,kakaoCheck} from '../server/auth/kakao-check.mjs';
import {randomBytes} from 'node:crypto';

const origin='https://example.onrender.com';
const id=randomBytes(16).toString('hex');

test('an environment flag never enables Kakao checks for an unrelated server',()=>{
  const env={KAKAO_CHECK_UNTIL_MS:'3000'};
  for(const mode of ['staging','production','development','test'])
    assert.equal(checkWindow({mode,hosted:true,selected:{PAYMENT:'disabled'}},env,1000),false);
  for(const until of [undefined,0,1000,99999999,'invalid'])
    assert.equal(checkWindow({mode:'staging',hosted:true},{KAKAO_CHECK_UNTIL_MS:until},1000),false);
});

test('anonymous authorization check uses PKCE with no cookie or secret and never follows a redirect',async()=>{
  let calls=0,query,options,endpoint;
  const result=await kakaoCheck(origin,id,async(url,init)=>{
    calls++;
    query=url.searchParams;
    options=init;
    endpoint=url.origin+url.pathname;
    return Response.redirect(query.get('redirect_uri')+'?state='+query.get('state')+'&error=login_required');
  });
  assert.equal(calls,1);
  assert.equal(endpoint,'https://kauth.kakao.com/oauth/authorize');
  assert.equal(query.get('client_id'),id);
  assert.equal(query.get('redirect_uri'),origin+'/api/v1/auth/callback/kakao');
  assert.equal(query.get('prompt'),'none');
  assert.equal(query.get('code_challenge_method'),'S256');
  assert.equal(query.get('code_challenge').length,43);
  assert.equal(query.has('client_secret'),false);
  assert.equal(options.credentials,'omit');
  assert.equal(options.redirect,'manual');
  assert.equal(options.headers,undefined);
  assert.equal(result,'callback_confirmed');
});

test('Kakao check rejects mixed responses and discloses only fixed result categories',async()=>{
  for(const suffix of ['&code=abc','&state=duplicate','&error=duplicate','&id_token=bad','#bad']){
    assert.equal(await kakaoCheck(origin,id,async({searchParams:p})=>
      Response.redirect(p.get('redirect_uri')+'?state='+p.get('state')+'&error=login_required'+suffix)),'unexpected_redirect');
  }
  assert.equal(await kakaoCheck(origin,id,async()=>Response.redirect('https://other.invalid/')),'unexpected_redirect');
  assert.equal(await kakaoCheck(origin,id,async()=>Response.redirect('https://accounts.kakao.com/login')),'account_redirect');
  assert.equal(await kakaoCheck(origin,id,async()=>new Response('error KOE004 '+id)),'login_disabled');
  assert.equal(await kakaoCheck(origin,id,async()=>new Response('error KOE006 '+id)),'callback_mismatch');
  assert.equal(await kakaoCheck(origin,id,async()=>{throw Error(id)}),'unavailable');
  assert.equal(await kakaoCheck(origin,'1700312',async()=>{throw Error()}),'client_id_format');
});
