import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,body} from './helpers/social.mjs';
import {authentication} from '../server/auth/index.mjs';
import {config} from '../server/config.mjs';
import {assertBetaRuntime,assertBetaDatabase} from '../server/beta-boundary.mjs';
import {reviewedPublicProvider,publicProviderApproved} from '../server/activation.mjs';
import {inspectRelease} from '../scripts/kr9-deploy.mjs';

async function enroll(ctx,user,name='kakao'){
  const {authorize,request:r}=ctx;
  assert.equal(await authorize(user,name),'/signup');
  await r(user,'/auth/signup',body(name,'reviewer'));
  await r(user,'/auth/onboard',{nickname:'여행자'});
  return (await r(user,'/auth/status')).user.id;
}

test('두 공급자와 이메일 주소가 같아도 자동 병합 금지, 비밀번호와 연결 요청 모두 필요',async t=>{
  const ctx=await fixture(t),{authorize,opts,request:r,denied,db,runtime}=ctx;
  const email=await ctx.member('mail');
  opts.email=email.email;
  const first=await enroll(ctx,'first');
  const second=await enroll(ctx,'second','naver');
  assert.equal(new Set([first,second,email.id]).size,3);
  assert.equal((await db.query("SELECT count(*)::int n FROM members WHERE email IS NULL")).rows[0].n,2);
  await denied('mail','/auth/social',{provider:'kakao',password:email.password});
  await denied('mail','/auth/social',{provider:'kakao',link:true,password:randomUUID()});
  assert.equal(await authorize('mail','kakao',{link:true,password:email.password}),'/login?social=error');
  opts.other=true;
  assert.equal(await authorize('mail','naver',{link:true,password:email.password}),'/account');
  assert.equal((await r('mail','/auth/account')).channel,'email');
  assert.equal(await authorize('browser','naver'),'/my');
  assert.equal((await r('browser','/auth/status')).user.id,email.id);
  await authentication(db,runtime);
  assert.equal((await r('browser','/auth/status')).user,null);
  assert.equal((await r('mail','/auth/status')).user.id,email.id);
});

test('소셜 전용 회원 · 재인증 후 다른 공급자 연결, 마지막 수단 보호, 해제 후 세션 회수',async t=>{
  const ctx=await fixture(t),{authorize,request:r,denied,db}=ctx;
  const id=await enroll(ctx,'me');
  await denied('me','/auth/social',{provider:'naver',link:true});
  assert.equal(await authorize('me','kakao',{reauth:true}),'/account?reauth=1');
  assert.equal((await r('me','/auth/unlink',{provider:'kakao'},409)).code,'LAST_LOGIN');
  assert.equal(await authorize('me','naver',{link:true}),'/account');
  const data=await r('me','/auth/account');
  assert.equal(data.channel,'kakao');
  assert.deepEqual(data.social.map(p=>p.provider).sort(),['kakao','naver']);
  await denied('me','/auth/unlink',{provider:'kakao'});
  assert.equal(await authorize('alt','naver'),'/my');
  assert.equal((await r('alt','/auth/status')).user.id,id);
  assert.equal(await authorize('me','naver',{reauth:true}),'/account?reauth=1');
  await r('me','/auth/unlink',{provider:'kakao'});
  for(const who of ['alt','me'])assert.equal((await r(who,'/auth/status')).user,null);
  assert.equal(await authorize('me','naver'),'/my');
  assert.equal((await r('me','/auth/account')).channel,'kakao');
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,1);
});

for(const name of ['kakao','naver'])test(name+' · 중복 가입 경합, 중단·재개, 탈퇴 후 재가입 차단',async t=>{
  const ctx=await fixture(t),{authorize,request:r,raw,db}=ctx;
  for(const who of ['one','two'])assert.equal(await authorize(who,name),'/signup');
  const responses=await Promise.all(['one','two'].map(who=>raw(who,'/auth/signup',body(name,'reviewer'))));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,403]);
  await Promise.all(responses.map(r=>r.json()));
  assert.equal((await db.query('SELECT * FROM members')).rowCount,1);
  assert.equal((await db.query('SELECT * FROM consent_events')).rowCount,3);
  assert.equal(await authorize('resume',name),'/onboarding');
  await r('resume','/auth/onboard',{nickname:'이어가기'});
  await r('resume','/auth/preferences',{notifications:true,marketing:true});
  await r('resume','/auth/preferences',{notifications:true,marketing:false});
  assert.deepEqual((await r('resume','/auth/account')).history.filter(x=>x.policy==='marketing').map(x=>x.accepted),[false,true,false]);
  assert.equal(await authorize('resume',name,{reauth:true}),'/account?reauth=1');
  assert.equal((await r('resume','/auth/withdraw',{confirm:true})).status,'WITHDRAWN');
  assert.equal(await authorize('retry',name),'/login?social=error');
  assert.equal((await r('retry','/auth/status')).pending,undefined);
  await ctx.denied('retry','/auth/signup',body(name,'business'));
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,1);
});

test('MFA 관리자 가입 경로별 집계와 로그인 시각, 상태 변경, 원문 비공개',async t=>{
  const ctx=await fixture(t),{request:r,authorize,admin,opts}=ctx;
  await admin();
  const id=await enroll(ctx,'member','naver');
  const path='/admin/console/privacy/members?role=reviewer&channel=naver';
  await r('member',path,undefined,403);
  await r('ops','/auth/social',{provider:'naver',link:true},403);
  const list=await r('ops',path);
  assert.deepEqual(list.channels,[{channel:'naver',total:1,week:1}]);
  assert.deepEqual(list.rows[0].providers,['naver']);
  assert(list.rows[0].last_login&&list.rows[0].onboarded);
  assert(!JSON.stringify(list).includes('naver_member'));
  assert.equal((await r('ops',path.replace('naver','kakao'))).rows.length,0);
  await r('ops',path.replace('naver','admin'),undefined,422);
  await r('ops','/auth/suspend',{id,reason:'운영 검증'});
  assert.equal(await authorize('again','naver'),'/login?social=error');
  const {health}=await r('ops','/admin/console/operations');
  assert.equal(health.failures.find(x=>x.scope==='naver').count,1);
  await r('ops','/auth/restore',{id,reason:'해제 검증'});
  assert.equal(await authorize('again','naver'),'/my');
  opts.denied=true;
  assert.equal(await authorize('anon','naver'),'/login?social=cancelled');
});

test('승인되지 않은 소셜 환경 · 초대·소유자·운영 혼용과 콜백 변경 거절',async()=>{
 const e={APP_ENV:'production',APP_BASE_URL:'https://stampy.example.org',DATABASE_SCHEMA:'stampy',
  DATABASE_URL:'postgresql://stampy_runtime@db.test.supabase.co/postgres',SUPABASE_URL:'https://test.supabase.co',
  PUBLIC_SOCIAL_SIGNUP_ENABLED:'true',PUBLIC_SIGNUP_ENABLED:'true',AUTH_SEND_ENABLED:'true',AUTH_PROVIDER:'supabase',
  EMAIL_FROM:'sender@example.org',EMAIL_PROVIDER:'resend',STORAGE_PROVIDER:'supabase',EVIDENCE_STORAGE_APPROVED:'true',
  PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',PAYMENT_ENABLED:'false',FREE_RECRUITMENT_ENABLED:'true',
  NAVER_CLIENT_ID:randomUUID(),NAVER_CLIENT_SECRET:randomUUID()};
 for(const bad of [{PRIVATE_BETA_ENABLED:'true'},{APP_ENV:'staging'},{KAKAO_OWNER_SIGNUP:'true'},
   {STAGING_SOCIAL_INVITE:randomUUID()},{PUBLIC_SOCIAL_SIGNUP_ENABLED:'1'},{PAYMENT_ENABLED:'true'},{EMAIL_FROM:'onboarding@resend.dev'},{NAVER_PKCE:'1'}])
   assert.throws(()=>config({...e,...bad}));
 const c=config(e);
 assert.throws(()=>assertBetaRuntime(c));
 assert.equal(publicProviderApproved(c,e,'naver'),false);
 assert((await inspectRelease(e)).issues.includes('SOCIAL_ISOLATION'));
 const app={pkce:false,clientId:e.NAVER_CLIENT_ID,callback:'tested',privacy:'terms',approval:'reviewed',
   redirect:c.origin+'/api/v1/auth/callback/naver'};
 const audit={mode:c.mode,...c.target,isolation:'done',directSignupBlocked:'done',domain:'done',identity:'auth',
   email:'mail',mailReceipt:'done',signup:'signup',legal:'terms',publicMail:'done',storage:'done',publicSocial:'done',
   versions:{privacy:'v1',service:'v1',marketing:'v1'},social:{naver:app}};
 assert(reviewedPublicProvider(c,e,'naver',audit));
 for(const patch of [{approval:null},{pkce:true},{clientId:randomUUID()},{redirect:app.redirect+'/'}])
  assert(!reviewedPublicProvider(c,e,'naver',{...audit,social:{naver:{...app,...patch}}}));
});

test('한 번 처리한 인가 코드는 새 state에서도 공급자에 재전송하지 않으며 가입 티켓은 만료된다', async t=>{
 const {request:r,raw,db,opts,authorize,denied}=await fixture(t);
 async function begin(){
   const {url}=await r('user','/auth/social',{provider:'naver'});
   const response=await fetch(url,{redirect:'manual'});
   return new URL(response.headers.get('location')).searchParams;
 }
 const submit=async params=>(await raw('user','/auth/callback/naver?'+params)).headers.get('location');
 const first=await begin();
 assert.equal(await submit(first),'/signup');
 const second=await begin();
 second.set('code',first.get('code'));
 assert.equal(await submit(second),'/login?social=error');
 assert.equal(opts.exchanges,1);
 assert.equal(await authorize('user','naver'),'/signup');
 await db.exec("UPDATE oauth_flows SET expires_at=now() WHERE subject IS NOT NULL");
 await denied('user','/auth/signup',body('naver','business'));
 assert.equal((await db.query('SELECT 1 FROM members')).rowCount,0);
 assert.equal(await authorize('user','naver'),'/signup');
 await r('user','/auth/signup',body('naver','business'));
 assert.equal((await db.query('SELECT 1 FROM members')).rowCount,1);
});

test('공개 가입 서버는 소유자 카카오 시험 이력이 남은 DB를 거절한다', async t=>{
 const {db,member}=await fixture(t);
 const runtime={hosted:true,publicSocial:true};
 await assertBetaDatabase(db,runtime);
 const user=await member('owner');
 await db.query("UPDATE members SET signup_channel='owner_trial' WHERE account_id=$1",[user.id]);
 await assert.rejects(assertBetaDatabase(db,runtime),/Separate public/);
});
