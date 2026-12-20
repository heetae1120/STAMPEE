import {notify} from '../server/records.mjs';
import {drainMail} from '../server/transaction-mail.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {lab} from './helpers/identity.mjs';
import {verify} from './helpers/compliance.mjs';
import {approve,directory,pay,shop,desk} from './helpers/commerce.mjs';
import {standardCampaign} from './helpers/server.mjs';
import {rehearseRestore} from './helpers/recovery.mjs';
import {randomUUID} from 'node:crypto';
import {handlers} from '../server/jobs.mjs';
import {runOne} from '../server/queue.mjs';

test('A–H: opt-in → verified organization, selection, rewards, reports, partial reversal, settlement, independent PostgreSQL restore',async t=>{
 const ctx=await lab(t),{request:r,db,member,admin,raw,at}=ctx;
 for(const [who,landing] of [['brand','brands'],['rookie','home']]){
   const {version}=await r(who,'/tracking');
   await r(who,'/tracking',{version,analytics:true,ads:false,touch:{landing,utm_source:'naver',utm_medium:'organic'}});
   await r(who,'/tracking/events',{name:'page_view',id:randomUUID()});
 }
 const brand=await member('brand','business');
 await admin();await verify(ctx,brand);
 const reader=await member('rookie');
 for(const who of ['active','excellent'])await member(who);
 ctx.location=await directory(ctx);
 await r('ops',desk+'samples',{});
 let order;
 ctx.purchase=async c=>{order=await pay(ctx,c)};
 const request=async(who,path,body,...rest)=>{
   if(path.endsWith('/selection'))await r('brand',path.replace('/manage/','/business/').replace('/selection','/candidates'),{ids:body.ids});
   const result=await r(who,path,body,...rest);
   if(path.endsWith('/experience')&&body.action==='completed'){
     await r('rookie','/me/notifications');
     await r('rookie','/me/notifications');
   }
   return result;
 };
 const {campaign:c,applications:a}=await standardCampaign({...ctx,request},{organization_id:brand.organization_id});
 await r('active','/reviewer/applications/'+a.rookie.id,undefined,404);
 await r('ops','/admin/console/rewards',{id:'tea',name:'차',digital:true,supplier:'합성 공급처',payer:'시험 부담',description:'',cost:3,perAccountLimit:null,active:true,reason:'등록'});
 await r('ops','/admin/console/rewards/tea/stock',{delta:2,reason:'입고',idempotencyKey:randomUUID()});
 const redeem={idempotencyKey:randomUUID(),expectedCost:3};
 const claim=await r('rookie','/reviewer/rewards/tea/redeem',redeem);
 const voucher=randomUUID().toUpperCase();
 await r('ops','/admin/console/redemptions/'+claim.id+'/fulfilled',{voucher,expires:'2099-12-31'});
 assert.equal((await r('rookie','/reviewer/rewards')).balance,0);
 const exp=(action,extra)=>r('ops','/manage/applications/'+a.active.id+'/experience',{action,reason:'일정 처리',...extra});
 await exp('scheduled',{scheduledAt:at(12)});await exp('no_show');
 let current=(await r('ops','/manage/campaigns/'+c.id)).campaign;
 for(const state of ['reviewing','completed'])current=await r('ops','/manage/campaigns/'+c.id+'/state',{state,version:current.version,reason:'완료'});
 const promised=(await db.query("SELECT changes->'reward' AS terms FROM audit_events WHERE target=$1 AND action='application.apply'",[a.rookie.id])).rows[0].terms;
 assert.equal(promised.stamps,3);assert.equal(promised.sticker_id,'st-cup');assert(promised.campaignVersion>0);
 const reports='/business/report-files';
 const report=await r('brand',reports,{kind:'final',campaignIds:[c.id]});
 const file=reports+'/'+report.id;
 assert.equal((await r('brand',file)).snapshot.campaigns[0].counts.approved,1);
 const csv=await raw('brand',file+'/csv');
 assert.equal(csv.status,200);assert((await csv.text()).includes(c.title));
 const failed=await runOne(db,handlers({}));
 assert.equal(failed.status,'done');
 const pdf=await raw('brand',file+'/pdf');
 assert.equal(pdf.status,200);assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
 const refund=await r('brand',shop+'orders/'+order.id+'/refunds',{key:randomUUID(),reason:'일부 취소',amount:1000});
 await r('ops',desk+'orders/'+order.id+'/refunds/'+refund.id,{action:'approve',amount:1000,protect:true,campaign:'completed',reason:'기존 보상 보호'});
 const d=at(0).slice(0,10);
 await r('ops',desk+'statements',{rows:[{reference:'file-1',mode:'MOCK',number:order.number,approved:order.total,cancelled:1000,fee:900,
   expected:order.total-1900,due:d,received:d,actual:order.total-1900}]});
 const data=await r('ops','/admin/console/marketing?period=all');
 for(const name of ['sign_up_complete','business_signup_complete','business_verification_complete','reviewer_onboarding_complete','application_complete',
   'reviewer_selected','experience_complete','review_submitted','review_approved','stamp_earned','sticker_earned','reward_redemption_complete',
   'purchase','campaign_published','refund'])assert.equal(data.counts[name],1,name);
 assert.equal(data.counts.report_downloaded,2);
 assert.equal(data.sales.summary.net,order.total-1000);
 await r('rookie','/privacy/requests',{kind:'access',message:'열람 요청',current:reader.password});
 await r('rookie','/tracking',{analytics:false,ads:false});
 assert.equal((await r('ops','/admin/console/marketing?period=all')).counts.application_complete,undefined);
 const second=await pay(ctx,await approve(ctx,{recruit_start:at(34),recruit_end:at(39),announce_at:at(40),
   experience_start:at(41),experience_end:at(47),review_due:at(78)}));
 const full=await r('brand',shop+'orders/'+second.id+'/refunds',{key:randomUUID(),reason:'전액 취소',amount:second.total});
 await r('ops',desk+'orders/'+second.id+'/refunds/'+full.id,{action:'approve',amount:second.total,protect:true,campaign:'approved',reason:'미사용 전액'});
 assert.equal((await r('brand',shop+'orders/'+second.id)).refunded,second.total);
 const fileId=(await db.query('SELECT id FROM private_evidence LIMIT 1')).rows[0].id;
 await r('ops','/evidence/'+fileId+'/ticket',{});
 // Assert source events, including the same deadline read twice, before dispatch.
 const mail=await db.query('SELECT template,count(*)::int AS n FROM transaction_mail GROUP BY template');
 const counts=Object.fromEntries(mail.rows.map(x=>[x.template,x.n]));
 for(const key of ['application_received','selected','visit_status','review_due','review_changes','review_approved',
   'stamps_awarded','sticker_awarded','reward_requested','reward_fulfilled','approved','requested','refunded','report','verification'])assert(counts[key],key);
 assert.equal(counts.review_due,1);
 assert.equal(await drainMail(db,ctx.runtime,async()=>new Response(null,{status:429})),'queued');
 await db.exec("UPDATE transaction_mail SET due_at=now() WHERE attempts=1");
 let claimed=0;
 for(let i=0;i<200;i++){
   const result=await drainMail(db,ctx.runtime);
   if(!result){
     const more=await db.query("SELECT 1 FROM transaction_mail WHERE state='queued'");
     if(!more.rowCount)break;
     // Simulate the next minute, keeping the actual worker's rate limit.
     assert.equal((await db.query("SELECT * FROM transaction_mail WHERE claimed_at>now()-interval '1 minute'")).rowCount,30);
     await db.exec("UPDATE transaction_mail SET claimed_at=now()-interval '2 minutes' WHERE claimed_at IS NOT NULL");
   }else{assert.equal(result,'accepted');claimed++}
 }
 assert.equal(claimed,mail.rows.reduce((sum,r)=>sum+r.n,0));
 assert.equal((await db.query("SELECT 1 FROM transaction_mail WHERE state='accepted' AND attempts=2")).rowCount,1);
 assert.equal((await db.query("SELECT 1 FROM delivery_attempts WHERE template='payment' AND state<>'held'")).rowCount,0);
 console.log('LOCAL_SERVICE_EVENTS',claimed);
 // Take a copy with one queued notice and one ambiguous in-flight notice.
 await db.transaction(async tx=>{
   for(const kind of ['review_due','review_changes'])await notify(tx,reader.id,kind,randomUUID(),'복원 훈련',randomUUID());
   await tx.query("UPDATE transaction_mail SET state='sending',attempts=1 WHERE state='queued' AND template='review_due'");
   await tx.query("INSERT INTO delivery_attempts(template,state) VALUES('verify','queued'),('reset','sending')");
   await tx.query("INSERT INTO conversion_delivery(event_id) SELECT id FROM measurement_events LIMIT 1");
 });
 await rehearseRestore(db,t,reader,voucher);
});
