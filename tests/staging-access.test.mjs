import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {config} from '../server/config.mjs';
import {reviewedAuth,privateBetaApproved,reviewedSocial,reviewedStagePayment,authorized,stagingPaymentApproved,stagingSocialApproved,trialRecipient} from '../server/activation.mjs';
import {readiness,routes} from '../scripts/staging-check.mjs';
const random=()=>randomBytes(32).toString('hex');
function target(){
  const env={APP_ENV:'staging',APP_BASE_URL:'https://stampy-lab.onrender.com',DATABASE_SCHEMA:'stampy',
    DATABASE_URL:'postgres://host.invalid/postgres',AUTH_PROVIDER:'supabase',STORAGE_PROVIDER:'supabase',
    EMAIL_PROVIDER:'resend',PAYMENT_PROVIDER:'toss',SUPABASE_URL:'https://demo.supabase.co',
    SUPABASE_PUBLISHABLE_KEY:random(),SUPABASE_SERVER_SECRET_KEY:random(),SESSION_SECRET:random(),ENCRYPTION_KEY:random(),
    RESEND_API_KEY:random(),RESEND_WEBHOOK_SECRET:'whsec_'+random(),RESEND_ACCOUNT_EMAIL:'mail@example.org',
    EMAIL_FROM:'onboarding@resend.dev',AUTH_TEST_RECIPIENTS:'mail@example.org',AUTH_SEND_ENABLED:'true',
    PUBLIC_SIGNUP_ENABLED:'true',EVIDENCE_STORAGE_APPROVED:'true',STAGING_SOCIAL_INVITE:random(),
    KAKAO_CLIENT_ID:random(),KAKAO_CLIENT_SECRET:random(),NAVER_CLIENT_ID:random(),NAVER_CLIENT_SECRET:random(),
    PAYMENT_MODE:'TEST',PAYMENT_ENABLED:'true',PAYMENT_TEST_APPROVED:'true',TOSS_MID:'merchant-test',
    TOSS_CLIENT_KEY:'test_ck_'+random(),TOSS_SECRET_KEY:'test_sk_'+random(),
    TOSS_WEBHOOK_SECRET:random(),TOSS_WEBHOOK_KEY_ENCODING:'utf8'};
  const c=config(env);
  const reviewed={...c.target,mode:'staging',identity:'identity-check',signup:'signup-check',email:'mail-check',
    isolation:'db-isolation',directSignupBlocked:'direct-check',domain:'issued-url',mailReceipt:'mail-result',legal:'terms-check',
    versions:{privacy:'v001',service:'v002',marketing:'v003'},storage:'private-storage',
    social:{kakao:{callback:'check-callback',privacy:'check-data',clientId:env.KAKAO_CLIENT_ID}},
    toss:{mid:env.TOSS_MID,clientKey:env.TOSS_CLIENT_KEY,encoding:'utf8',signatureSample:'sample-check',
      contract:'test-scope',refund:'refund-check',recovery:'recovery-check',operators:'auth-check'}};
  return {env,c,reviewed};
}
test('First read-only Render deployment accepts only a matching platform hostname and URL',()=>{
  const host='stampy-staging-demo.onrender.com';
  const env={APP_ENV:'staging',RENDER:'true',RENDER_SERVICE_TYPE:'web',IS_PULL_REQUEST:'false',
    RENDER_EXTERNAL_HOSTNAME:host,RENDER_EXTERNAL_URL:'https://'+host,DATABASE_URL:'postgres://db.invalid/postgres',
    AUTH_PROVIDER:'disabled',PAYMENT_PROVIDER:'disabled',PAYMENT_ENABLED:'false',PUBLIC_SIGNUP_ENABLED:'false'};
  assert.equal(config(env).origin,'https://'+host);
  assert.equal(config({...env,APP_BASE_URL:'https://example.invalid'}).origin,'https://example.invalid');
  for(const patch of [{APP_ENV:'production'},{RENDER:'false'},{RENDER_SERVICE_TYPE:'worker'},
    {IS_PULL_REQUEST:'true'},{AUTH_PROVIDER:'supabase'},{PAYMENT_PROVIDER:'toss'},{PAYMENT_ENABLED:'true'},
    {PUBLIC_SIGNUP_ENABLED:'true'},{RENDER_EXTERNAL_HOSTNAME:'elsewhere.onrender.com'},
    {RENDER_EXTERNAL_URL:'http://'+host},{RENDER_EXTERNAL_URL:'https://'+host+'/path'},
    {RENDER_EXTERNAL_HOSTNAME:host+'.invalid',RENDER_EXTERNAL_URL:'https://'+host+'.invalid'}])
    assert.throws(()=>config({...env,...patch}),/HTTPS same-origin required/);
});
test('No custom domain: strictly derive provider callbacks from the Render HTTPS service URL',()=>{
  const {env}=target(),origin=env.APP_BASE_URL;
  assert.deepEqual(routes(origin),{app:origin,kakao:origin+'/api/v1/auth/callback/kakao',naver:origin+'/api/v1/auth/callback/naver',
    webhook:origin+'/api/v1/payments/webhook',resend:origin+'/api/v1/mail/resend',success:origin+'/checkout/success',fail:origin+'/checkout/fail'});
  for(const address of ['http://lab.onrender.com',origin+'/',origin+'?test',origin+'/login',origin+'.other.com',
    'https://access@lab.onrender.com','https://a.b.onrender.com','https://localhost'])assert.throws(()=>routes(address));
});
test('TEST release binds provider, specific Supabase target, web origin, merchant and webhook key representation',()=>{
  const {env,c,reviewed:r}=target();
  assert(reviewedSocial(c,env,'kakao',r));
  assert(!reviewedSocial(c,env,'naver',r));
  assert(!reviewedSocial(c,{...env,KAKAO_CLIENT_ID:'different'},'kakao',r));
  assert(!reviewedSocial(c,{...env,STAGING_SOCIAL_INVITE:env.SESSION_SECRET},'kakao',r));
  for(const key of ['SESSION_SECRET','NAVER_CLIENT_SECRET','KAKAO_CLIENT_SECRET','TOSS_WEBHOOK_SECRET'])
    assert(!reviewedSocial(c,{...env,[key]:env.STAGING_SOCIAL_INVITE.toUpperCase()},'kakao',r));
  assert(reviewedStagePayment(c,env,r));
  for(const key of ['mid','clientKey','signatureSample','operators','contract','encoding','refund','recovery'])
    assert(!reviewedStagePayment(c,env,{...r,toss:{...r.toss,[key]:''}}));
  for(const patch of [{PAYMENT_MODE:'PRODUCTION'},{TOSS_MID:'other'},{TOSS_WEBHOOK_KEY_ENCODING:'hex'},{EVIDENCE_STORAGE_APPROVED:'false'}])
    assert(!reviewedStagePayment(c,{...env,...patch},r));
  for(const other of [{...c,mode:'production'},{...c,ssl:'disable'},config({...env,SUPABASE_URL:'https://other.supabase.co'}),
    config({...env,APP_BASE_URL:'https://elsewhere.onrender.com'}),config({...env,DATABASE_URL:'postgres://other.invalid/postgres'})]){
    assert(!reviewedSocial(other,env,'kakao',r));
    assert(!reviewedStagePayment(other,env,r));
  }
  // This revision ships no operator approval even with a complete environment.
  assert(!stagingPaymentApproved(c,env));
  assert(!stagingSocialApproved(c,env,'kakao'));
  for(const feature of ['identity','social','signup','evidence','payment','transactions'])assert(!authorized(c,feature));
});
test('Trial mail is limited to a single owner in staging. No multi-address or live send',()=>{
  const {c,env}=target(),to=env.RESEND_ACCOUNT_EMAIL;
  assert(trialRecipient(c,env,to));
  assert(!trialRecipient({...c,mode:'production'},env,to));
  assert(!trialRecipient(c,env,'other@example.org'));
  assert(!trialRecipient(c,{...env,AUTH_TEST_RECIPIENTS:to+',other@example.org'},to));
  assert(!trialRecipient(c,{...env,RESEND_ACCOUNT_EMAIL:''},to));
});
test('Preflight never emits secrets or mistakes configuration for provider verification',()=>{
  const {env}=target(),output=readiness(env);
  assert.deepEqual(output.missing,[]);
  assert.deepEqual(output.issues,[]);
  assert.equal(output.result,'BLOCKED');
  assert(output.locked.includes('toss')&&output.locked.includes('signup'));
  assert.equal(output.externalTests,'NOT RUN');
  for(const value of Object.values(env).filter(v=>v.length>14))assert(!JSON.stringify(output).includes(value));
  assert(readiness({...env,TOSS_SECRET_KEY:'live_sk_'+random()}).issues.length);
  assert(readiness({}).missing.includes('TOSS_MID'));
});

test('비공개 초대 승인은 전용 DB와 발신 도메인에 한정하고, 일반 가입과 유료 주문을 열지 않는다',()=>{
  const {env,reviewed}=target();
  const e={...env,STAGING_SOCIAL_INVITE:undefined,PRIVATE_BETA_ENABLED:'true',PUBLIC_SIGNUP_ENABLED:'false',EMAIL_FROM:'beta@example.org',
    DATABASE_URL:'postgresql://stampy_runtime.demo@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres'};
  const c=config(e),r={...reviewed,...c.target,privateBeta:'beta-only',verifiedSender:'domain-reviewed',isolatedBeta:'dedicated-db'};
  assert(reviewedAuth(c,'signup',r));
  assert(reviewedStagePayment(c,e,r));
  assert(!reviewedSocial(c,e,'kakao',r));
  assert(!reviewedAuth({...c,privateBeta:false},'signup',r));
  const other=config({...e,DATABASE_URL:e.DATABASE_URL.replace('runtime.demo','runtime.other')});
  assert.deepEqual(other.target,c.target);
  assert(!reviewedAuth(other,'signup',r));
  assert(!reviewedStagePayment(other,e,r));
  for(const key of ['privateBeta','verifiedSender','isolatedBeta','storage','legal','signup']){
    assert(!reviewedAuth(c,'signup',{...r,[key]:undefined}));
    assert(!reviewedStagePayment(c,e,{...r,[key]:undefined}));
  }
  for(const patch of [{EMAIL_FROM:env.EMAIL_FROM},{PUBLIC_SIGNUP_ENABLED:'true'},{PAYMENT_MODE:'PRODUCTION'},
    {PAYMENT_TEST_APPROVED:'false'},{KAKAO_OWNER_SIGNUP:'true'}])assert.throws(()=>config({...e,...patch}));
  const setup={...e,PAYMENT_ENABLED:'false',PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',
    PAYMENT_TEST_APPROVED:'false',APPROVE_OWNER_INVITE:'staging',ADMIN_INVITE_EMAIL:e.RESEND_ACCOUNT_EMAIL};
  assert.throws(()=>config(setup));
  assert.throws(()=>config({...setup,ADMIN_INVITE_EMAIL:'other@example.org'},{ownerInvite:true}));
  assert.throws(()=>config(e,{ownerInvite:true}));
  const cli=config(setup,{ownerInvite:true});
  assert(cli.privateBeta&&!authorized(cli,'identity')&&!authorized(cli,'signup'));
  assert(!privateBetaApproved(c));
  assert(!authorized(c,'signup'));
  assert(!stagingPaymentApproved(c,e));
});
