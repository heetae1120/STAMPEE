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
   return r(who,path,body,...rest);
 };
 const {campaign:c,applications:a}=await standardCampaign({...ctx,request},{organization_id:brand.organization_id});
 await r('active','/reviewer/applications/'+a.rookie.id,undefined,404);
 await r('ops','/admin/console/rewards',{id:'tea',name:'차',description:'',cost:3,perAccountLimit:null,active:true,reason:'등록'});
 await r('ops','/admin/console/rewards/tea/stock',{delta:2,reason:'입고',idempotencyKey:randomUUID()});
 const redeem={idempotencyKey:randomUUID(),expectedCost:3};
 await r('rookie','/reviewer/rewards/tea/redeem',redeem);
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
 await rehearseRestore(db,t,reader);
});
