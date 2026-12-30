import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {inspectPublicRelease} from '../scripts/kr12-readiness.mjs';

const random=()=>randomBytes(32).toString('hex');
const sha=random().slice(0,40);
function target(){
  const url=new URL('postgresql://stampy_runtime@db.synthetic.supabase.co/postgres');
  url.password=random();
  return {
    APP_ENV:'production',APP_BASE_URL:'https://stampee.co.kr',STAMPY_RELEASE_SHA:sha,
    DATABASE_URL:url.href,DATABASE_SCHEMA:'stampy',DATABASE_SSL_MODE:'verify-full',
    SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_SERVER_SECRET_KEY:random(),SUPABASE_PUBLISHABLE_KEY:random(),
    SESSION_SECRET:random(),ENCRYPTION_KEY:random(),SUPPORT_EMAIL:'inbox@example.org',EMAIL_FROM:'login@mail.stampee.co.kr',
    RESEND_API_KEY:'re_'+random(),RESEND_WEBHOOK_SECRET:'whsec_'+random(),AUTH_SEND_ENABLED:'true',
    AUTH_PROVIDER:'supabase',STORAGE_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',EVIDENCE_STORAGE_APPROVED:'true',
    PUBLIC_SIGNUP_ENABLED:'true',PUBLIC_SOCIAL_SIGNUP_ENABLED:'true',FREE_RECRUITMENT_ENABLED:'true',
    KAKAO_CLIENT_ID:random(),KAKAO_CLIENT_SECRET:random(),PAYMENT_ENABLED:'false',PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',
    NODE_ENV:'production',RENDER:'true',RENDER_SERVICE_TYPE:'web',RENDER_GIT_COMMIT:sha,RENDER_GIT_BRANCH:'main'
  };
}

test('KR12 · 공개용 설정만으로 웹과 작업자의 출시 승인을 대체할 수 없다',()=>{
  const web=target(),worker={...web,RENDER_SERVICE_TYPE:'worker',STAMPY_PDF_ENGINE:'weasyprint'};
  for(const [env,role] of [[web,undefined],[web,'web'],[worker,'worker']]){
    const result=inspectPublicRelease(env,role,sha);
    assert.deepEqual(result,{status:'BLOCKED',issues:['PRODUCTION_REVIEW','SOCIAL_REVIEW'],missing:[],runtime:'NOT_RUN'});
  }
  assert(inspectPublicRelease({...web,RENDER_GIT_BRANCH:'develop'},'web',sha).issues.includes('BRANCH'));
  assert(inspectPublicRelease(web,'worker',sha).issues.includes('SERVICE_ROLE'));
  assert(inspectPublicRelease(worker,'worker',random()).issues.includes('IMAGE_REVISION'));
  assert(inspectPublicRelease({...worker,STAMPY_PDF_ENGINE:''},'worker',sha).issues.includes('PDF_ENGINE'));
});

test('KR12 · 도메인, 연락처, 프로젝트, 결제, 시험 설정을 따로 검사한다',()=>{
  const env=target();
  for(const [patch,code] of [
    [{APP_BASE_URL:'https://stampy-staging.onrender.com'},'APP_BASE_URL'],
    [{EMAIL_FROM:env.SUPPORT_EMAIL},'EMAIL_FROM'],[{EMAIL_FROM:'user@notstampee.co.kr'},'EMAIL_FROM'],
    [{EMAIL_FROM:'user@stampee.co.kr.example.org'},'EMAIL_FROM'],[{SUPPORT_EMAIL:'a@b.org\r\nCc:bad'},'SUPPORT_EMAIL'],
    [{SUPABASE_URL:'https://different.supabase.co'},'DEDICATED_DATABASE'],
    [{DATABASE_URL:'broken'},'CONFIG'],[{ENCRYPTION_KEY:env.SESSION_SECRET},'SESSION_KEYS'],
    [{PAYMENT_MODE:'TEST'},'PAYMENT_MODE'],[{TOSS_SECRET_KEY:random()},'FREE_ONLY_ISOLATION'],
    [{KAKAO_OWNER_SIGNUP:'true'},'FREE_ONLY_ISOLATION'],[{KAKAO_CLIENT_SECRET:''},'SOCIAL_CREDENTIALS'],
    [{FREE_RECRUITMENT_ENABLED:'false'},'FREE_RECRUITMENT_ENABLED']
  ])assert(inspectPublicRelease({...env,...patch}).issues.includes(code),code);
  assert(!inspectPublicRelease({...env,EMAIL_FROM:'login@stampee.co.kr'}).issues.includes('EMAIL_FROM'));
});

test('KR12 · 빈 환경과 설정 오류는 외부 호출 없이 차단하고 출력에서 민감값을 제외한다',()=>{
  const env=target();
  for(const settings of [{},env,{...env,DATABASE_URL:'invalid'+env.SESSION_SECRET}]){
    const run=spawnSync(process.execPath,['scripts/kr12-readiness.mjs'],{env:settings,encoding:'utf8',timeout:5000});
    assert.equal(run.status,1);
    assert.deepEqual(JSON.parse(run.stdout),inspectPublicRelease(settings));
    for(const k of ['EMAIL_FROM','SUPPORT_EMAIL','KAKAO_CLIENT_ID','KAKAO_CLIENT_SECRET','SESSION_SECRET',
      'SUPABASE_SERVER_SECRET_KEY','DATABASE_URL','RESEND_WEBHOOK_SECRET','RESEND_API_KEY'])
      assert(!(run.stdout+run.stderr).includes(env[k]),k);
  }
});
