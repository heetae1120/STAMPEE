import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setup,shop,offer} from './helpers/commerce.mjs';
import {standardCampaign} from './helpers/server.mjs';
import {runOne} from '../server/queue.mjs';
import {handlers} from '../server/jobs.mjs';

test('bounded loopback load and transactional replay on native PostgreSQL',async t=>{
 const ctx=await setup(t),{request:r,db,origin}=ctx;
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 assert.equal(ctx.runtime.gateway.mode,'MOCK');
 async function sample(name,n,fn){
   const start=performance.now(),usage=process.cpuUsage();
   const results=await Promise.allSettled(Array.from({length:n},async(_,i)=>{
     const at=performance.now();await fn(i);return Math.round(performance.now()-at);
   }));
   const duration=performance.now()-start,delta=process.cpuUsage(usage);
   const times=results.filter(v=>v.status==='fulfilled').map(v=>v.value).sort((a,b)=>a-b);
   const stats=(await db.query(`SELECT (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database()) AS connections,
    (SELECT count(*)::int FROM background_jobs WHERE status='pending') AS queued`)).rows[0];
   const p=[.5,.95,.99].map(f=>times[Math.ceil(f*times.length)-1]);
   console.log('LOAD',JSON.stringify({name,n,p,fail:n-times.length,rps:+(1000*times.length/duration).toFixed(1),
    cpu:+((delta.user+delta.system)/duration/10).toFixed(1),rss:Math.round(process.memoryUsage().rss/1048576),...stats}));
   const failure=results.find(x=>x.status==='rejected');
   if(failure)throw failure.reason;
   assert(duration<30000&&process.memoryUsage().rss<1024**3,'stop on resource ceiling');
 }
 const accounts=await Promise.all(['rookie','active','excellent'].map(w=>ctx.member(w)));
 await sample('local-login',3,i=>r('login'+i,'/auth/login',accounts[i]));
 const request=async(who,path,b,...rest)=>{
   if(['/applications','/review'].some(s=>path.endsWith(s))&&b){
     let value;
     await sample(path.endsWith('/review')?'submit':'apply',1,async()=>{value=await r(who,path,b,...rest)});
     return value;
   }
   return r(who,path,b,...rest);
 };
 let order;
 const purchase=async c=>{
   const q=await offer(ctx,c);
   await sample('order-replay',5,async()=>{order=await r('brand',shop+'orders',q)});
   const payment=await r('brand',shop+'orders/'+order.id+'/checkout',{});
   await sample('mock-confirm',5,()=>r('brand',shop+'confirm',payment));
 };
 const {campaign}=await standardCampaign({...ctx,request,purchase},{organization_id:ctx.brand.organization_id});
 await r('ops','/admin/console/rewards',{id:'tea',name:'차',description:'',cost:3,perAccountLimit:null,active:true,reason:'등록'});
 await r('ops','/admin/console/rewards/tea/stock',{delta:1,reason:'입고',idempotencyKey:randomUUID()});
 const key=randomUUID();
 await sample('redeem-replay',5,()=>r('rookie','/reviewer/rewards/tea/redeem',{idempotencyKey:key,expectedCost:3}));
 const f={key:randomUUID(),reason:'시험',amount:1000};
 await sample('refund-replay',5,()=>r('brand',shop+'orders/'+order.id+'/refunds',f));
 await r('brand','/business/report-files',{kind:'interim',campaignIds:[campaign.id]});
 await sample('pdf',1,async()=>assert.equal((await runOne(db,handlers({}))).status,'done'));
 const page=async path=>{const res=await fetch(origin+path);assert.equal(res.status,200);await res.text()};
 for(const n of [1,5,10,25,50]){
   await sample('home',n,()=>page('/'));
   await sample('list',n,()=>page('/experiences'));
   await sample('detail',n,()=>page('/experiences/'+campaign.id));
   await sample('admin',n,()=>r('ops','/admin/console/dashboard'));
 }
 const row=(await db.query(`SELECT (SELECT count(*)::int FROM sale_orders) AS orders,(SELECT count(*)::int FROM sale_refunds) AS refunds,
   (SELECT count(*)::int FROM sale_rights) AS rights,(SELECT sum(amount)::int FROM stamp_ledger) AS balance,
   (SELECT stock FROM reward_items WHERE id='tea') AS stock`)).rows[0];
 assert.deepEqual(row,{orders:1,refunds:1,rights:1,balance:0,stock:0});
});
