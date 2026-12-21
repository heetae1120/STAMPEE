import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {preflight,observations} from '../scripts/kr-beta-preflight.mjs';

const key=()=>randomBytes(32).toString('hex');
const target=()=>({
  APP_ENV:'staging',APP_BASE_URL:'https://beta-test.onrender.com',DATABASE_SCHEMA:'stampy',
  DATABASE_URL:'postgresql://stampy_runtime.demo@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres',
  AUTH_PROVIDER:'supabase',STORAGE_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',
  SUPABASE_URL:'https://demo.supabase.co',SUPABASE_PUBLISHABLE_KEY:key(),SUPABASE_SERVER_SECRET_KEY:key(),
  EMAIL_FROM:'invite@example.org',RESEND_API_KEY:'re_'+key(),RESEND_WEBHOOK_SECRET:'whsec_'+key(),
  AUTH_TEST_RECIPIENTS:'ops@example.org,pilot@example.org',RESEND_ACCOUNT_EMAIL:'ops@example.org',
  ENCRYPTION_KEY:key(),SESSION_SECRET:key(),AUTH_SEND_ENABLED:'true',PUBLIC_SIGNUP_ENABLED:'false',
  PRIVATE_BETA_ENABLED:'true',PAYMENT_ENABLED:'false',PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF'
});

test('환경변수만으로 초대나 전액 할인 모집 권리를 승인하지 않고 원격 DB도 조회하지 않는다',async()=>{
  const e=target();
  const r=await preflight(e,{database:true});
  assert.deepEqual(r.issues,['INVITATION_RELEASE']);
  assert.deepEqual(r.orders,['EVIDENCE_STORAGE','TEST_GATEWAY']);
  assert.equal(r.enrollment,'BLOCKED');
  assert.equal(r.freeRecruitment,'BLOCKED');
  for(const k of ['database','delivery','storageAccess','checkout'])assert.equal(r[k],'NOT_RUN');
  for(const k of ['DATABASE_URL','RESEND_API_KEY','AUTH_TEST_RECIPIENTS','RESEND_ACCOUNT_EMAIL','SUPABASE_URL',
    'EMAIL_FROM','SUPABASE_SERVER_SECRET_KEY','SESSION_SECRET','ENCRYPTION_KEY'])assert(!JSON.stringify(r).includes(e[k]));
});

test('발신자, 공개 가입, 소유자 전용 시험 및 DB 프로젝트가 섞이면 차단한다',async()=>{
  const e=target();
  const direct='postgresql://stampy_runtime@db.demo.supabase.co/postgres';
  assert.deepEqual((await preflight({...e,DATABASE_URL:direct})).issues,['INVITATION_RELEASE']);
  for(const [patch,code] of [
    [{EMAIL_FROM:'onboarding@resend.dev'},'SENDER'],[{KAKAO_TRIAL_CAMPAIGNS:'true'},'ISOLATION'],
    [{KAKAO_OWNER_SIGNUP:'true'},'ISOLATION'],[{PUBLIC_SIGNUP_ENABLED:'true'},'ISOLATION'],
    [{APP_ENV:'production'},'PRIVATE_STAGING'],[{SESSION_SECRET:e.ENCRYPTION_KEY},'SESSION_KEYS'],
    [{DATABASE_URL:e.DATABASE_URL.replace('.demo@','.elsewhere@')},'DATABASE_TARGET'],
    [{DATABASE_URL:direct.replace('db.demo','db.other')},'DATABASE_TARGET'],
    [{DATABASE_URL:direct.replace('stampy_runtime','postgres')},'DATABASE_TARGET']
  ]){
    const result=await preflight({...e,...patch},{database:true});
    assert(result.issues.includes(code),code);
    assert.equal(result.database,'NOT_RUN');
  }
  const empty=await preflight({});
  assert(empty.missing.includes('SUPABASE_SERVER_SECRET_KEY'));
  assert.equal(empty.enrollment,'BLOCKED');
});

test('일시 중지·약관 누락을 신청 단계별로 구분하고 운영 기록의 원문을 내보내지 않는다',()=>{
  const status={binding:true,ownerMfa:true,worker:'fresh',failed:0,overdue:0,mailIssues:0,grants:1,controlsValid:true,
    policies:['privacy','marketing','service'].map(policy=>({policy,ready:true})),
    switches:['signup','recruitment','orders','payment','maintenance'].map(name=>({key:'pause.'+name,applied:false})),
    sensitive:key()};
  const before=observations(status);
  assert(before.enrollmentOpen&&before.recruitmentOpen&&before.policiesReady);
  assert.equal(before.activeInvites,1);
  assert(!JSON.stringify(before).includes(status.sensitive));
  status.switches[2].applied=true;
  assert(observations(status).enrollmentOpen&&!observations(status).recruitmentOpen);
  status.policies.pop();
  assert(!observations(status).policiesReady);
  status.controlsValid=false;
  assert(!observations(status).enrollmentOpen);
});

import {config} from '../server/config.mjs';
test('서버도 사전 점검과 동일하게 초대 전용 환경과 충돌하는 설정을 거부한다',()=>{
  for(const patch of [{KAKAO_ADMIN_TEST:'true'},{KAKAO_TRIAL_CAMPAIGNS:'true'},{STAGING_SOCIAL_INVITE:key()},
    {TRANSACTION_SEND_ENABLED:'true'},{PAYMENT_MODE:'PRODUCTION'},{PAYMENT_TEST_APPROVED:'true'},
    {EMAIL_FROM:'Onboarding@Resend.dev'},{DATABASE_SCHEMA:'public'},{STORAGE_PROVIDER:'disabled'}])
    assert.throws(()=>config({...target(),...patch}),/Dedicated private beta/,Object.keys(patch)[0]);
});
