import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,approve,pay} from './helpers/commerce.mjs';
import {handlers} from '../server/jobs.mjs';
import {runOne} from '../server/queue.mjs';
import {postgres} from '../server/postgres.mjs';
import {config} from '../server/config.mjs';
import {setTimeout as wait} from 'node:timers/promises';

test('leased PDF does not occupy a single-connection pool or block admin and fences an expired renderer',async t=>{
 const ctx=await setup(t),{db,request}=ctx;
 const campaign=await approve(ctx);await pay(ctx,campaign);
 const report=await request('brand','/business/report-files',{kind:'interim',campaignIds:[campaign.id]});
 const schema=(await db.query('SELECT current_schema() AS name')).rows[0].name;
 const single=postgres({...config(),max:1},schema);
 const start=Promise.withResolvers(),finish=Promise.withResolvers();
 const tasks={...handlers({}),pdf:async()=>{start.resolve();return finish.promise}};
 const stale=runOne(single,tasks);
 try{
   await start.promise;
   await wait(1000);
   const before=performance.now();
   await single.transaction(async tx=>{
     await tx.query('SELECT 1 FROM generated_reports WHERE id=$1 FOR UPDATE NOWAIT',[report.id]);
     await tx.query("SELECT 1 FROM background_jobs WHERE kind='pdf' FOR UPDATE NOWAIT");
   });
   await request('ops','/admin/console/operations');
   console.log('UNBLOCKED_MS',Math.round(performance.now()-before));
   assert.equal(await runOne(single,tasks),null);
   await db.exec("UPDATE background_jobs SET lease_until=now()-interval '1 second' WHERE kind='pdf'");
   assert.equal((await runOne(single,{...tasks,pdf:async()=>Buffer.from('%PDF-new')})).status,'done');
 }finally{
   finish.resolve(Buffer.from('%PDF-stale'));
   try{assert.equal((await stale).status,'superseded')}finally{await single.close()}
 }
 const data=(await db.query("SELECT bytes FROM report_renders WHERE status='ready'")).rows;
 assert.equal(data.length,1);assert.equal(data[0].bytes.toString(),'%PDF-new');
 assert.equal((await db.query("SELECT 1 FROM notifications WHERE kind='report'")).rowCount,1);
});
