import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {lab} from './helpers/identity.mjs';
import {setup,approve,prepare,shop} from './helpers/commerce.mjs';
import {isolated} from './helpers/postgres.mjs';
import {conversion} from '../server/measurement.mjs';
import {commerceTick} from '../server/commerce/tick.mjs';
import {rehearse} from '../server/marketing-providers.mjs';

test('server consent clock excludes a delayed pre-consent conversion even one second earlier',async t=>{
 const {db,request:r,member,clock}=await lab(t);
 const a=await member('reader');
 clock.now=new Date(Date.now()+60000);
 const {version}=await r('reader','/tracking');
 await r('reader','/tracking',{analytics:true,ads:true,version});
 for(const delta of [-1000,0])await db.transaction(tx=>conversion(tx,a.id,'campaign_draft_created',{key:randomUUID(),when:new Date(+clock.now+delta).toISOString()}));
 assert.equal((await db.query("SELECT * FROM measurement_events WHERE name='campaign_draft_created'")).rowCount,1);
 let attempts=0;
 assert.equal(await rehearse({external:false,channels:{capi:{}}},async()=>{attempts++;throw Error('offline')}),'failed');
 assert.equal(attempts,3);
});
test('terminated PostgreSQL test connection rolls back its uncommitted change and pool recovers',async t=>{
 const db=await isolated(t);
 await assert.rejects(db.transaction(async tx=>{
   const {pid}=(await tx.query('SELECT pg_backend_pid() AS pid')).rows[0];
   await tx.exec("INSERT INTO worker_alerts(kind,target) VALUES('fault','rollback')");
   assert((await db.query('SELECT pg_terminate_backend($1,3000) AS stopped',[pid])).rows[0].stopped);
   await tx.query('SELECT 1');
 }),e=>/terminat|closed|not queryable/i.test(e.message));
 assert.equal((await db.query("SELECT * FROM worker_alerts WHERE kind='fault'")).rowCount,0);
});
test('isolated HTTP process exits after mock capture, restart reconciles once without repeating capture',async t=>{
 const ctx=await setup(t),{cookies,db,runtime,at}=ctx;
 const {o,payment,path}=await prepare(ctx,await approve(ctx));
 const schema=(await db.query('SELECT current_schema() AS name')).rows[0].name;
 const child=fork(new URL('./helpers/interrupted-order.mjs',import.meta.url),[schema,at(0)],{execArgv:[],stdio:['ignore','ignore','inherit','ipc']});
 t.after(()=>{if(child.exitCode===null)child.kill()});
 const exit=once(child,'exit');
 const [origin]=await Promise.race([once(child,'message'),exit]);
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 const post=fetch(origin+'/api/v1'+shop+'confirm',{method:'POST',headers:{origin,'X-Stampy':'1','content-type':'application/json',cookie:'stampy_sid='+cookies.brand.stampy_sid},body:JSON.stringify(payment),signal:AbortSignal.timeout(30000)});
 await assert.rejects(post);
 assert.equal((await exit)[0],43);
 assert.equal((await ctx.request('brand',path)).state,'processing');
 for(let i=0;i<2;i++)await commerceTick(db,runtime.gateway,'test',at(0.1));
 assert.equal((await ctx.request('brand',path)).state,'paid');
 for(const table of ['sale_rights','simulated_pg'])assert.equal((await db.query('SELECT * FROM '+table)).rowCount,1);
 assert.equal((await db.query("SELECT * FROM sale_events WHERE kind='approved' AND order_id=$1",[o.id])).rowCount,1);
});
