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
