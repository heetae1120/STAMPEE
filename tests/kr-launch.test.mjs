import {setTimeout as sleep} from 'node:timers/promises';
import {quarantineCopy} from '../scripts/restore-rehearsal.mjs';
import {assertWorkerTarget} from '../server/worker-safety.mjs';
import {config} from '../server/config.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lab,signup} from './helpers/identity.mjs';
import {setup,approve,prepare,pay,offer,shop,desk} from './helpers/commerce.mjs';
import {migrate} from '../server/db.mjs';
import {schedule} from '../server/jobs.mjs';
import {isolated} from './helpers/postgres.mjs';
import {authorized,paymentApproved,approvals} from '../server/activation.mjs';

const path='/admin/console/operations',stop=path+'/stop',beta=path+'/beta';
const reason='service';
const summary=async r=>(await r('ops',path)).launch;
const freeze=async r=>r('ops',stop,{versions:(await summary(r)).versions,reason});

test('출시 점검 · 운영 승인과 DB 이관을 교차 확인하고 알 수 없는 이관을 거부한다',async t=>{
 const db=await isolated(t,{mode:'test'});
 const prod={mode:'production',hosted:true};
 for(const name of Object.keys(approvals))assert.equal(authorized(prod,name),false,name);
 assert(!paymentApproved(prod));
 await migrate(db,{mode:'test',checkOnly:true});
 await assert.rejects(migrate(db,{mode:'production',checkOnly:true}),/environment mismatch/);
 await db.query("INSERT INTO schema_migrations(name,checksum) VALUES('999_future.sql','unrecognized')");
 await assert.rejects(migrate(db,{mode:'test',checkOnly:true}),/Unexpected migration/);
});

test('출시 점검 · 누락된 가입 중지 설정은 기본 차단하고 정상 설정을 임의로 바꾸지 않는다',async t=>{
 const {db,request:r,admin}=await lab(t);
 await admin();
 await db.exec("UPDATE platform_settings SET value='null' WHERE key='pause.signup'");
 assert.equal((await r('anon','/auth/status')).signupEnabled,false);
 await r('anon','/auth/signup',signup(),503);
 const d=await summary(r);
 assert.equal(d.controlsValid,false);
 assert.deepEqual(d.switches.filter(s=>!s.valid).map(s=>s.key),['pause.signup']);
 await r('ops',stop,{reason,versions:d.versions},409);
 assert.equal((await db.query("SELECT value FROM platform_settings WHERE key='pause.orders'")).rows[0].value,false);
});

test('출시 점검 · 작업자 수신 없음·지연·미래 시각, 밀린 작업, 정책과 승인 상태를 구분한다',async t=>{
 const {db,request:r,admin}=await lab(t);
 const user=await admin();
 const initial=await summary(r);
 assert.equal(initial.worker,'missing');
 assert(initial.canStop&&initial.binding&&initial.ownerMfa);
 assert.equal(initial.policies.length,3);
 assert(initial.policies.every(x=>!x.ready));
 assert.deepEqual(initial.decisions,{total:20,approved:0});
 assert.deepEqual(initial.approvals,{signup:false,transactions:false,payment:false,indexing:false});
 assert(!JSON.stringify(initial).includes(user.email));
 await schedule(db);
 assert.equal((await summary(r)).worker,'fresh');
 await db.exec("UPDATE worker_pulse SET seen_at=now()-interval '121 seconds';UPDATE background_jobs SET run_at=now()-interval '11 minutes'");
 const late=await summary(r);
 assert.equal(late.worker,'stale');
 assert.equal(late.overdue,2);
 await db.exec("UPDATE worker_pulse SET seen_at=now()+interval '1 hour'; UPDATE background_jobs SET status='failed',last_error='private-data'");
 const future=await r('ops',path);
 assert.equal(future.launch.worker,'future');
 assert.equal(future.launch.failed,2);
 assert(!JSON.stringify(future).includes('private-data'));
});

test('긴급 중지 · 설정 변경 경합은 전부 롤백하고 중복 중지는 추가 이력을 남기지 않는다',async t=>{
 const {db,request:r,admin,member}=await lab(t);
 await admin();await member('reader');
 const initial=await summary(r);
 await r('reader',stop,{versions:initial.versions,reason},403);
 await r('ops',stop,{versions:initial.versions,reason:'free-form'},422);
 await r('ops','/admin/console/settings/pause.tracking',{version:1,value:true,reason:'점검'},200,'PATCH');
 await r('ops',stop,{versions:initial.versions,reason},409);
 assert((await r('visitor','/auth/status')).signupEnabled);
 const result=await freeze(r);
 assert.equal(result.changed,6);
 const closed=await summary(r);
 assert(closed.stopped);
 assert.equal((await freeze(r)).changed,0);
 const counts=await db.query("SELECT action,count(*)::int AS n FROM audit_events WHERE action IN ('operations.stop','settings.update') GROUP BY action");
 assert.deepEqual(Object.fromEntries(counts.rows.map(x=>[x.action,x.n])),{'settings.update':7,'operations.stop':1});
 await db.exec("UPDATE login_sessions SET mfa_at=now()-interval '11 minutes' WHERE mfa_at IS NOT NULL");
 for(const target of [stop,beta]){
   const err=await r('ops',target,{versions:closed.versions,reason},403);
   assert.equal(err.code,'MFA_REQUIRED');
 }
});

test('긴급 중지 · 신규 주문·결제·공개·가입은 차단하면서 기존 거래 복구와 환불은 허용한다',async t=>{
 const ctx=await setup(t),{request:r}=ctx;
 const c=await approve(ctx),order=await pay(ctx,c);
 const unpaid=await prepare(ctx,await approve(ctx));
 const pending=await offer(ctx,await approve(ctx));
 await freeze(r);
 await r('visitor','/auth/signup',signup(),503);
 assert.equal((await r('visitor','/tracking')).maintenance,true);
 await r('brand',shop+'orders',pending,503);
 await r('brand',shop+'confirm',unpaid.payment,503);
 const orderPath=shop+'orders/'+order.id;
 assert((await r('brand',orderPath+'/publish',{})).blocked);
 assert.equal((await r('brand',orderPath)).state,'paid');
 await r('brand',orderPath+'/recover',{});
 const f=await r('brand',orderPath+'/refunds',{key:randomUUID(),amount:order.total,reason:'시험'});
 await r('ops',desk+'orders/'+order.id+'/refunds/'+f.id,{action:'approve',amount:order.total,campaign:'approved',protect:true,reason:'검토'});
 assert.equal((await r('brand',orderPath)).refunded,order.total);
});

test('제한 가입 · 실습 전용, 만료와 검증 실패 롤백, 동시 요청 중 한 번만 허용',async t=>{
 const {db,request:r,raw,admin,runtime}=await lab(t);
 await admin();
 const form={...signup(),email:randomUUID()+'@stampy.test'};
 const allow={action:'allow',role:form.role,email:form.email};
 await r('ops',beta,allow,403);
 // Independently exercise the local-only branch, with the real command covered in Chromium.
 runtime.journey={beta:true};
 for(const bad of [{email:'owner@stampy.test'},{role:'admin'},{email:'unused@example.test'}])
   await r('ops',beta,{...allow,...bad},422);
 await r('ops',beta,allow);
 await r('ops',beta,allow,409);
 await db.exec("UPDATE auth_links SET expires_at=now()-interval '1 second' WHERE purpose='local-beta'");
 await r('expired','/auth/signup',form,403);
 await r('ops',beta,allow);
 await r('bad','/auth/signup',{...form,privacy:false},422);
 assert.equal((await summary(r)).grants,1);
 const results=await Promise.all(['first','second'].map(who=>raw(who,'/auth/signup',form)));
 assert.deepEqual(results.map(x=>x.status).sort(),[200,403]);
 assert.equal((await summary(r)).grants,0);
 await r('ops',beta,allow,409);
 assert.equal((await db.query("SELECT 1 FROM members WHERE email=$1 AND status='EMAIL_UNVERIFIED'",[form.email])).rowCount,1);
 const audit=(await db.query("SELECT * FROM audit_events WHERE action LIKE 'beta.%'")).rows;
 assert.equal(audit.filter(x=>x.action==='beta.signup').length,1);
 assert(!JSON.stringify(audit).includes(form.email));
});

test('운영 총괄은 점검만 가능하고 점검 정보는 일반 회원에게 비공개다',async t=>{
 const {request:r,admin,member}=await lab(t);
 await admin();
 const b=signup();
 await r('ops','/auth/admin-invite',{email:b.email,role:'OPERATIONS_MANAGER'});
 await admin('manager',b,false);
 const {launch}=await r('manager',path);
 assert.equal(launch.canStop,false);
 await r('manager',stop,{reason,versions:launch.versions},403);
 await r('manager',beta,{role:'reviewer',email:'visitor@stampy.test',action:'allow'},403);
 await member('reader');
 await r('reader',path,undefined,403);
 await r('anon',path,undefined,401);
 assert((await r('anon','/auth/status')).signupEnabled);
});

test('예약 공개 직전 상태 조회와 긴급 중지가 모집 권리를 먼저 사용하지 않는다',async t=>{
 const ctx=await setup(t),{request:r,clock,at,db}=ctx;
 const c=await approve(ctx),order=await pay(ctx,c);
 const p=shop+'orders/'+order.id;
 assert.equal((await r('brand',p+'/publish',{})).state,'scheduled');
 clock.now=new Date(at(2));
 await freeze(r);
 await r('brand',p);
 assert.equal((await db.query('SELECT state FROM campaigns WHERE id=$1',[c.id])).rows[0].state,'scheduled');
 assert.equal((await db.query('SELECT state FROM sale_rights WHERE order_id=$1',[order.id])).rows[0].state,'assigned');
});

test('복원 보호 · 원본 DB나 잘못 지정한 복원 대상에서는 세션과 메일을 건드리지 않는다',async t=>{
 const {db,admin}=await lab(t);
 await admin();
 const c=config(),url=new URL(c.url);
 const schema=(await db.query('SELECT current_schema() AS name')).rows[0].name;
 await assertWorkerTarget(db,'test');
 await assert.rejects(assertWorkerTarget(db,'production'),/not eligible/);
 await assert.rejects(quarantineCopy(db,c,schema),/Disposable/);
 url.pathname='/stampy_test_restore_'+randomUUID().replaceAll('-','');
 await assert.rejects(quarantineCopy(db,{...c,url:url.href},schema),/mismatch/);
 assert.equal((await db.query('SELECT 1 FROM login_sessions')).rowCount,1);
});

for(const route of ['/admin/console/session','/admin/console/settings','/admin/console/settings/pause.recruitment']){
 test('중지 경로 재검증 · '+route+'에서 예약 공개와 권리 소진을 먼저 실행하지 않는다',async t=>{
   const ctx=await setup(t),{request:r,clock,at,db}=ctx;
   const c=await approve(ctx),order=await pay(ctx,c);
   const p=shop+'orders/'+order.id;
   await r('brand',p+'/publish',{});
   clock.now=new Date(at(2));
   if(route.endsWith('pause.recruitment')){
     await r('ops',route,{version:1,value:true,reason:'모집 중지 훈련'},200,'PATCH');
   }else await r('ops',route);
   await freeze(r);
   await r('brand',p);
   const read=async()=> (await db.query(`SELECT c.state,r.state AS entitlement FROM campaigns c JOIN sale_rights r
     ON r.campaign_id=c.id WHERE c.id=$1`,[c.id])).rows[0];
   assert.deepEqual(await read(),{state:'scheduled',entitlement:'assigned'});
   const current=await summary(r);
   await r('ops','/admin/console/settings/pause.recruitment',
     {version:current.versions['pause.recruitment'],value:false,reason:'모집만 재개'},200,'PATCH');
   await r('brand',p);
   assert.deepEqual(await read(),{state:'open',entitlement:'consumed'});
   assert.equal((await r('visitor','/auth/status')).signupEnabled,false);
 });
}

// Hold only the synthetic address's lock. Wait for the actual HTTP signup
// to reach the lock before expiring the invitation or committing the stop.
for(const scenario of ['기한 경과','가입 중지']){
 test('초대 재검증 · 가입 요청이 허용 기록을 기다리는 중 '+scenario,async t=>{
   const {db,request:r,raw,admin,runtime}=await lab(t);
   await admin();
   runtime.privateBeta=true;
   const form={...signup(),email:randomUUID()+'@stampy.test'};
   const allow={action:'allow',email:form.email,role:form.role};
   const {code}=await r('ops',beta,allow);
   assert.equal((await db.query("SELECT 1 FROM auth_links WHERE purpose='private-beta' AND expires_at-issued_at=interval '24 hours'")).rowCount,1);
   let request;
   await db.transaction(async tx=>{
     await tx.query("SELECT pg_advisory_xact_lock(hashtext(digest)) FROM auth_links WHERE purpose='private-beta'");
     request=raw('guest','/auth/signup',{...form,code});
     const deadline=Date.now()+5000;
     while(!(await tx.query(`SELECT 1 FROM pg_locks WHERE locktype='advisory' AND NOT granted
       AND pg_backend_pid()=ANY(pg_blocking_pids(pid))`)).rowCount){
       assert(Date.now()<deadline,'가입 요청의 잠금 대기 확인');
       await sleep(10);
     }
     if(scenario==='기한 경과')
       await tx.query("UPDATE auth_links SET expires_at=clock_timestamp() WHERE purpose='private-beta'");
     else await freeze(r);
   });
   const result=await request;
   assert.equal(result.status,scenario==='기한 경과'?403:503);
   assert.equal((await result.json()).error.code,scenario==='기한 경과'?'BETA_REQUIRED':'PAUSED');
   assert.equal((await db.query('SELECT 1 FROM members WHERE email=$1',[form.email])).rowCount,0);
   if(scenario==='가입 중지'){
     assert.equal((await summary(r)).grants,1);
     await r('ops',beta,{...allow,action:'revoke'});
   }
   assert.equal((await summary(r)).grants,0);
 });
}

test('운영 점검 재검증 · 거래 메일 지연과 처리 중단을 실제 작업 대상별로 구분한다',async t=>{
 const {db,request:r,admin,member}=await lab(t);
 await admin();
 const {id}=await member('reader');
 for(const [state,delay] of [['queued',11],['queued',-5],['sending',6],['sending',1],['held',15]]){
   await db.query(`WITH n AS (
     INSERT INTO notifications(id,account_id,kind,subject,message)
       VALUES(gen_random_uuid(),$1,'reward_requested','test','가상 안내') RETURNING id)
     INSERT INTO transaction_mail(notification_id,environment,template,state,due_at,changed_at)
       SELECT id,'test','reward_requested',$2,now()-$3*interval '1 minute',now()-$3*interval '1 minute' FROM n`,[id,state,delay]);
 }
 const info=await r('ops',path);
 assert.equal(info.launch.mailIssues,2);
 assert.deepEqual(info.mailAttention.map(row=>row.state).sort(),['queued','sending']);
 assert(info.mailAttention.every(row=>row.kind==='보상'));
 assert(!JSON.stringify(info.mailAttention).includes(id));
});
