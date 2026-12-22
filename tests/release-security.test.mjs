import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setup,prepare,approve,pay,shop,desk,offer} from './helpers/commerce.mjs';
import {lab,signup} from './helpers/identity.mjs';
import {isolated} from './helpers/postgres.mjs';
import {migrate,seed} from '../server/db.mjs';
import {csvCell} from '../server/analytics/exports.mjs';
import {runOne,enqueue} from '../server/queue.mjs';
import {handlers} from '../server/jobs.mjs';

test('018 upgrade preserves records and PostgreSQL rejects a negative closing ledger balance',async t=>{
 const db=await isolated(t,{through:'018_finance.sql'});
 await seed(db);
 const post=n=>db.query("INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES(gen_random_uuid(),'rookie',$1,'test')",[n]);
 await post(1);await migrate(db);
 const result=await Promise.allSettled([post(-1),post(-1)]);
 assert.equal(result.filter(v=>v.status==='fulfilled').length,1);
 assert.equal((await db.query('SELECT sum(amount)::int AS balance FROM stamp_ledger')).rows[0].balance,0);
});

test('consent choices, public health, restricted diagnostics, origin and rollback-safe audit',async t=>{
 const {request:r,member,admin,origin,raw,db}=await lab(t);
 await member('reader');await member('other');
 await admin();
 const limited=signup();
 await r('ops','/auth/admin-invite',{email:limited.email,role:'ANALYST'});
 await admin('analyst',limited,false);
 const ops='/admin/console/operations';
 await r('reader',ops,undefined,403);
 await r('analyst',ops,undefined,403);
 const diagnostics=await r('ops',ops);
 assert.equal(diagnostics.db.migration,'038_social_membership.sql');
 assert.equal(diagnostics.external,false);
 const publicStatus=await r('none','/health');
 assert.deepEqual(Object.keys(publicStatus),['status','database','mode']);
 const response=await fetch(origin+'/login');
 assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.equal(response.headers.get('referrer-policy'),'no-referrer');
 assert.equal((await raw('reader','/tracking',{analytics:true,ads:false},{origin:'https://example.test'})).status,403);
 assert.equal((await raw('reader','/tracking',{analytics:true,ads:false},{'X-Stampy':''})).status,403);
 await r('reader','/tracking',{analytics:false,ads:false,ignored:'x'.repeat(65536)},413);
 await r('reader','/reviewer/applications/'+randomUUID(),undefined,404);
 assert((await db.query("SELECT 1 FROM sensitive_access WHERE purpose='applications.request' AND outcome='denied'")).rows.length);
 assert.equal(csvCell('  =1'),'"\'  =1"');
});

test('new business pauses preserve order recovery, history and refunds',async t=>{
 const ctx=await setup(t),{request:r}=ctx;
 const c=await approve(ctx),order=await pay(ctx,c);
 const next=await prepare(ctx,await approve(ctx));
 const pending=await offer(ctx,await approve(ctx));
 for(const k of ['orders','signup','payment','recruitment','tracking','maintenance']){
   await r('ops','/admin/console/settings/pause.'+k,{version:1,value:true,reason:'모의 점검'},200,'PATCH');
 }
 assert.equal((await r('visitor','/auth/status')).signupEnabled,false);
 await r('visitor','/auth/signup',signup(),503);
 assert.equal((await r('visitor','/tracking')).maintenance,true);
 await r('visitor','/tracking',{analytics:true,ads:true,version:'local-v1/test-09b'},403);
 await r('brand',shop+'orders',pending,503);
 await r('brand',shop+'confirm',next.payment,503);
 const path=shop+'orders/'+order.id;
 assert((await r('brand',path+'/publish',{})).blocked);
 assert.equal((await r('brand',path)).state,'paid');
 await r('brand',path+'/recover',{});
 const f=await r('brand',path+'/refunds',{key:randomUUID(),amount:order.total,reason:'시험'});
 await r('ops',desk+'orders/'+order.id+'/refunds/'+f.id,{action:'approve',amount:order.total,campaign:'approved',protect:true,reason:'검토'});
 assert.equal((await r('brand',path)).refunded,order.total);
});

test('worker rollback after write, release on restart, duplicate enqueue, retry and dead letter',async t=>{
 const db=await isolated(t);
 const submit=tx=>enqueue(tx,'email','sample');
 await Promise.all([db.transaction(submit),db.transaction(submit)]);
 const failing={email:async tx=>{
   await tx.exec("INSERT INTO worker_alerts(kind,target) VALUES('test','sample')");
   await tx.exec('SELECT 1/0');
 }};
 assert.equal((await runOne(db,failing)).status,'pending');
 assert.equal((await db.query('SELECT * FROM worker_alerts')).rows.length,0);
 await db.exec('UPDATE background_jobs SET run_at=now()');
 const mock=handlers({email:{send:async tx=>tx.exec("INSERT INTO worker_alerts(kind,target) VALUES('test','sample')")}});
 const two=await Promise.all([runOne(db,mock),runOne(db,mock)]);
 assert.deepEqual(two.filter(Boolean).map(v=>v.status),['done']);
 await db.transaction(tx=>enqueue(tx,'email','dead-letter'));
 for(const status of ['pending','pending','failed']){
   await db.exec('UPDATE background_jobs SET run_at=now()');
   assert.equal((await runOne(db,failing)).status,status);
 }
 assert.equal(await runOne(db,mock),null);
});

test('dashboard reads may overlap while manager suspension and logout stay fenced',async t=>{
 const {admin,db,request,runtime,cookies}=await lab(t);
 const user=await admin();
 let elapsed;
 await db.transaction(async tx=>{
   const req={method:'GET',headers:{cookie:'stampy_sid='+cookies.ops.stampy_sid}};
   await runtime.auth.actor(tx,req,'/admin/console/dashboard',true);
   // A second connection must wait before changing membership or deleting this session.
   for(const table of ['members','login_sessions']){
     await assert.rejects(db.query('SELECT account_id FROM '+table+' WHERE account_id=$1 FOR UPDATE NOWAIT',[user.id]),{code:'55P03'});
   }
   const read=request('ops','/admin/console/dashboard');
   const during=await Promise.race([read.then(()=>true),new Promise(resolve=>{const timeout=setTimeout(()=>resolve(false),2500);timeout.unref()})]);
   elapsed={during,read};
 });
 await elapsed.read;
 assert.equal(elapsed.during,true);
});
