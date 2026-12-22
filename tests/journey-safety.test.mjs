import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkHost,setClock} from '../scripts/journey.mjs';
import {campaignTime,campaignRoute,journeyTarget} from '../server/journey.mjs';
import {config} from '../server/config.mjs';
import {paymentGateway} from '../server/commerce/gateway.mjs';

test('Local only · fixed targets, independent namespaces, no hosted MOCK or environment overrides',()=>{
  const j=journeyTarget('journey'),qa=journeyTarget('qa-0123456789abcdef');
  for(const k of ['port','auth','pg','dir','namespace'])assert.notEqual(j[k],qa[k]);
  const memberQA=journeyTarget('members-qa-0123456789abcdef');
  const free=journeyTarget('free'),freeQA=journeyTarget('free-qa-0123456789abcdef');
  const ports=[qa,memberQA,freeQA].flatMap(lab=>[lab.auth,lab.pg,lab.port]);
  assert.equal(new Set(ports).size,9);
  for(const k of ['port','auth','pg','dir','namespace']){
    for(const other of [j,journeyTarget('beta'),journeyTarget('members'),freeQA])assert.notEqual(free[k],other[k]);
  }
  assert(ports.every(port=>port>1024&&port<32768));
  assert.throws(()=>journeyTarget('../other'));
  for(const key of ['APP_ENV','DATABASE_URL','SUPABASE_URL','SUPABASE_AUTH_URL','TOSS_CLIENT_KEY','DOCKER_HOST'])
    assert.throws(()=>checkHost({[key]:'external'}));
  const secret=randomBytes(32).toString('hex');
  const env={APP_ENV:'test',PORT:String(j.port),STAMPY_JOURNEY:'journey',LAB_PASSWORD:secret,
    DATABASE_URL:`postgresql://postgres:${secret}@127.0.0.1:${j.pg}/stampy_test_journey`,
    AUTH_PROVIDER:'supabase',SUPABASE_AUTH_URL:j.authUrl,EMAIL_PROVIDER:'outbox',
    PAYMENT_MODE:'MOCK',PAYMENT_PROVIDER:'mock',PAYMENT_ENABLED:'true'};
  const disabled={PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',PAYMENT_ENABLED:'false',FREE_RECRUITMENT_ENABLED:'true'};
  assert.throws(()=>config({...env,...disabled}));
  const isolated={...env,...disabled,STAMPY_JOURNEY:'free',PORT:String(free.port),SUPABASE_AUTH_URL:free.authUrl,
    DATABASE_URL:env.DATABASE_URL.replace(':'+j.pg+'/',':'+free.pg+'/')};
  assert(config(isolated).freeRecruitment);
  for(const patch of [{FREE_RECRUITMENT_ENABLED:'false'},{NAVER_CLIENT_ID:'example'},{PAYMENT_PROVIDER:'mock'}]){
    assert.throws(()=>config({...isolated,...patch}));
  }
  const c=config(env);
  assert.equal(paymentGateway({native:true},c,env).mode,'MOCK');
  for(const mode of ['staging','production']){
    assert.throws(()=>config({...env,APP_ENV:mode,APP_BASE_URL:'https://example.invalid'}));
    assert.equal(paymentGateway({native:true},{...c,mode,hosted:true},env).mode,'OFF');
  }
  for(const delta of [{SUPABASE_AUTH_URL:qa.authUrl},{DATABASE_URL:env.DATABASE_URL.replace('/stampy_test_journey','/stampy_test_identity')},
    {SUPABASE_AUTH_URL:'https://example.invalid'}, {PAYMENT_PROVIDER:'toss'},{PORT:'3400'}])
    assert.throws(()=>config({...env,...delta}));
});

test('KST · scoped campaign clock, wall-time fallback and invalid ranges',async t=>{
  const j={dir:await mkdtemp(join(tmpdir(),'stampy-time-'))};
  t.after(()=>rm(j.dir,{recursive:true,force:true}));
  const now=new Date().toISOString();
  const day=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  await setClock(j,day+'T09:00');
  assert.equal(campaignTime(j,now),day+'T00:00:00.000Z');
  assert.equal(campaignTime(null,now),now);
  for(const key of ['/auth/login','/auth/mfa','/account','/business/commerce/quote','/business/commerce/orders','/admin/console/privacy','/admin/console/operations/beta','/admin/console/operations/stop'])
    assert(!campaignRoute.test(key));
  for(const key of ['/campaigns','/reviewer/dashboard','/admin/console/operations','/reviewer/applications/id/draft','/me/applications/id/review','/business/commerce/orders/id/publish'])assert(campaignRoute.test(key));
  for(const value of ['bad',day+'T28:00','2000-01-01T09:00','2099-03-01T10:00'])await assert.rejects(setClock(j,value));
  await setClock(j,'live');assert.equal(campaignTime(j,now),now);
});
