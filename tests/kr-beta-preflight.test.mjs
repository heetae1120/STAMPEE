import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {preflight,observations,checkGuestPages} from '../scripts/kr-beta-preflight.mjs';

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
  const r=await preflight(e,{database:true,https:true});
  assert.equal(r.guestPages,'NOT_RUN');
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
  assert(observations(status,true).recruitmentOpen);
  status.switches[1].applied=true;
  assert(!observations(status,true).recruitmentOpen);
  status.policies.pop();
  assert(!observations(status).policiesReady);
  status.controlsValid=false;
  assert(!observations(status).enrollmentOpen);
});

import {config} from '../server/config.mjs';
test('무료 모집은 결제 설정 없이 초대·증빙 승인을 요구하고 결제 혼용을 거부한다',async()=>{
  const env={...target(),FREE_RECRUITMENT_ENABLED:'true'};
  assert(config(env).freeRecruitment);
  const r=await preflight(env,{database:true});
  assert.deepEqual(r.orders,['EVIDENCE_STORAGE']);
  assert.deepEqual(r.issues,['INVITATION_RELEASE']);
  assert.equal(r.freeRecruitment,'BLOCKED');
  assert.equal(r.database,'NOT_RUN');
  for(const patch of [{PAYMENT_MODE:'MOCK'},{PAYMENT_MODE:'TEST'},{TOSS_SECRET_KEY:key()},
    {APP_ENV:'production',PRIVATE_BETA_ENABLED:'false'},{FREE_RECRUITMENT_ENABLED:'yes'}]){
    assert.throws(()=>config({...env,...patch}));
  }
});
test('서버도 사전 점검과 동일하게 초대 전용 환경과 충돌하는 설정을 거부한다',()=>{
  for(const patch of [{KAKAO_ADMIN_TEST:'true'},{KAKAO_TRIAL_CAMPAIGNS:'true'},{STAGING_SOCIAL_INVITE:key()},
    {TRANSACTION_SEND_ENABLED:'true'},{PAYMENT_MODE:'PRODUCTION'},{PAYMENT_TEST_APPROVED:'true'},
    {EMAIL_FROM:'Onboarding@Resend.dev'},{DATABASE_SCHEMA:'public'},{STORAGE_PROVIDER:'disabled'}])
    assert.throws(()=>config({...target(),...patch}),/Dedicated private beta/,Object.keys(patch)[0]);
});

import {invitationIssues} from '../server/beta-readiness.mjs';
test('외부 초대 점검은 발신 대상 중복과 소유자 누락을 네트워크 연결 전에 알린다',async()=>{
 const e=target();
 for(const list of [e.RESEND_ACCOUNT_EMAIL,'a@example.org,b@example.org',
     e.AUTH_TEST_RECIPIENTS+',PILOT@example.org',e.AUTH_TEST_RECIPIENTS+',a@stampy.test']){
   const r=await preflight({...e,AUTH_TEST_RECIPIENTS:list},{database:true});
   assert(r.issues.includes('RECIPIENT_FORMAT'));
   assert.equal(r.database,'NOT_RUN');
   assert(!JSON.stringify(r).includes('@'));
 }
 assert((await preflight({})).missing.includes('DATABASE_URL'));
});

test('초대 발급 점검은 선택 마케팅 정책, 관리자 MFA, 작업자와 인증메일 결과를 함께 확인한다',()=>{
 const ready={binding:true,ownerMfa:true,worker:'fresh',failed:0,overdue:0,mailIssues:0,authMail:{issues:0},
    policies:['privacy','marketing','service'].map(policy=>({policy,ready:true})),controlsValid:true,
    switches:['pause.signup','pause.maintenance'].map(key=>({key,applied:false}))};
 assert.deepEqual(invitationIssues(ready),[]);
 for(const [patch,code] of [[{ownerMfa:false},'DB_OR_OWNER'],[{policies:ready.policies.slice(2)},'POLICIES'],
   [{authMail:undefined},'AUTH_MAIL'],[{authMail:{issues:1}},'AUTH_MAIL'],
   [{worker:'stale'},'WORKER_OR_MAIL'],[{switches:[]},'INTAKE']]){
   assert.deepEqual(invitationIssues({...ready,...patch}),[code]);
 }
});

test('승인 대상용 비로그인 화면 검사에서 공개 목록·리디렉션·누락된 보안 헤더를 구분하고 본문을 남기지 않는다',async()=>{
 const headers={'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
   'Content-Security-Policy':"frame-ancestors 'none'",'Strict-Transport-Security':'max-age=31536000'};
 const pages={
   '/api/v1/health':{data:{mode:'staging',status:'ok',database:1}},
   '/signup':'<meta name="stampy-managed"><meta name="stampy-auth"><meta name="stampy-private-beta">',
   '/api/v1/auth/status':{data:{privateBeta:true,signupEnabled:true,sandbox:false,socialSignupEnabled:false,providers:[],user:null}},
   '/api/v1/campaigns':{data:[]},'/robots.txt':'User-agent: *\nDisallow: /\n',
   '/sitemap.xml':'<?xml version="1.0"?><urlset xmlns="test"></urlset>'
 };
 const read=path=>new Response(typeof pages[path]==='string'?pages[path]:JSON.stringify(pages[path]),{headers});
 assert.deepEqual(await checkGuestPages(read),[]);
 assert.deepEqual(await checkGuestPages(read,true),['PRIVATE_SHELL','INVITE_ONLY']);
 pages['/signup']+='<meta name="stampy-free-recruitment">';
 pages['/api/v1/auth/status'].data.freeRecruitment=true;
 assert.deepEqual(await checkGuestPages(read,true),[]);
 pages['/api/v1/auth/status'].data.privateBeta=false;
 pages['/api/v1/campaigns'].data.push({title:key()});
 pages['/sitemap.xml']='<urlset><url/></urlset>';
 assert.deepEqual(await checkGuestPages(path=>{
   if(path==='/signup')return Response.redirect('https://example.invalid/');
   if(path==='/robots.txt')throw Error(key());
   if(path==='/api/v1/health')return Response.json(pages[path]);
   return read(path);
 }),['HEALTH','PRIVATE_SHELL','INVITE_ONLY','PRIVATE_CATALOG','ROBOTS','SITEMAP']);
});

test('초대 서버 전용 양식에는 실제 키가 없고 발송·결제·공개 가입은 기본 차단된다',async()=>{
 const template=parseEnv(await readFile(new URL('../.env.private-beta.example',import.meta.url),'utf8'));
 const initial=await preflight(template);
 assert.equal(initial.enrollment,'BLOCKED');
 assert.equal(initial.database,'NOT_RUN');
 for(const key of ['PUBLIC_SIGNUP_ENABLED','PAYMENT_ENABLED','AUTH_SEND_ENABLED','TRANSACTION_SEND_ENABLED'])
   assert.equal(template[key],'false');
 const fixture=target();
 for(const key of (await preflight({})).missing){
   assert.equal(template[key],'',key);
   template[key]=fixture[key];
 }
 const result=await preflight({...template,AUTH_SEND_ENABLED:'true'});
 assert.deepEqual(result.issues,['INVITATION_RELEASE']);
 assert.equal(result.enrollment,'BLOCKED');
});
