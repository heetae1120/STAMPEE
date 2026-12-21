import {trading} from './gateway.mjs';
import {compare} from './finance.mjs';
import {one,audit} from '../records.mjs';
import {AfterCommit} from '../http-results.mjs';
import {choice,date,integer,requireThat,text,uuid,yes} from '../validation.mjs';
import {forbidden,oneRow} from '../auth/security.mjs';
import {rows} from '../compliance/common.mjs';
import {requirePermission} from '../admin-permissions.mjs';
import {organization,saveVersion} from './catalog.mjs';
import {alert,event,lockOrder,requireNoHold} from './orders.mjs';
import {duration} from './pricing.mjs';
import {permittedChannels} from '../compliance/campaigns.mjs';
import {canApply} from './publication.mjs';
import {guard} from '../measurement.mjs';

const stages=['unpaid','before','open','closed','selected','experience','reviews','completed','shortfall','brand','reviewer','system'];
export function policy(ctx){
 return saveVersion({...ctx,b:{...ctx.b,code:'DEFAULT'}},'refund',b=>({
   terms:text(b.terms,'terms',1500),approved:yes(b.approved,'approved'),separate:yes(b.separate,'separate'),
   rules:Object.fromEntries(stages.map(k=>[k,choice(b.rules?.[k]??'review',k,['review','full','partial','extend','support','deny','stop'])]))
 }));
}
export async function stats(tx,c){
 const counts=await one(tx,`SELECT count(*)::int AS applicants,count(*) FILTER(WHERE a.status NOT IN ('excluded','cancelled'))::int AS valid,
 count(*) FILTER(WHERE a.status='selected')::int AS selected,count(*) FILTER(WHERE op.state='completed')::int AS completed,
 count(*) FILTER(WHERE r.status='approved')::int AS reviews FROM applications a LEFT JOIN operations op ON a.id=op.application_id
 LEFT JOIN reviews r ON r.application_id=a.id WHERE a.campaign_id=$1`,[c.id]);
 const ended=!['approved','scheduled','open'].includes(c.state);
 const stage=c.state==='completed'?'completed':counts.reviews?'reviews':c.state==='experiencing'?'experience':counts.selected?'selected':ended?'closed':c.state==='open'?'open':'before';
 return {...counts,stage,ended,target:c.quota,shortage:Math.max(0,c.quota-(counts.selected||['selecting','experiencing','reviewing','completed'].includes(c.state)?counts.selected:counts.valid))};
}
async function context(tx,c,o,cause){
 const info=await stats(tx,c);
 const {snapshot}=await one(tx,'SELECT snapshot FROM commerce_quotes WHERE id=$1',[o.quote_id]);
 const rules=snapshot.refund?.spec.approved?snapshot.refund.spec.rules:{};
 const keys=[info.stage,...(info.ended&&info.shortage?['shortfall']:[]),...(cause&&cause!=='other'?[cause]:[])];
 const ruleset=new Set(keys.map(k=>rules[k]??'review'));
 return {...info,cause,campaign:c.state,policy:snapshot.refund?.version??null,suggestion:ruleset.size===1?[...ruleset][0]:'review'};
}
export const refunds=(tx,id)=>rows(tx,`SELECT f.* FROM sale_refunds f LEFT JOIN sale_events e
 ON e.order_id=f.order_id AND e.kind='requested' AND e.ref=f.id::text WHERE f.order_id=$1 ORDER BY e.id,f.created_at,f.id`,[id]);
// Compare a committed operation sequence across the unlocked PG round trip.
// A lookup started before another cancellation must not change its outcome.
export async function refundVersion(tx,id){
 return (await one(tx,`SELECT max(id) AS version FROM sale_events WHERE order_id=$1
   AND kind IN ('refunding','retry_refund','refunded')`,[id])).version;
}
async function requireBalance(tx,o){
 await requireNoHold(tx,o.campaign_id);
 requireThat(!await oneRow(tx,`SELECT 1 FROM sale_alerts WHERE order_id=$1 AND kind IN ('mismatch','refund')
   AND resolved_at IS NULL`,[o.id]),'PG 상태를 재조회한 뒤 환불을 진행하세요.',409,'BALANCE_UNKNOWN');
}
export const succeeded=x=>x.state==='succeeded';
export const openRefund=x=>!succeeded(x)&&x.state!=='rejected';
export const sum=xs=>xs.reduce((n,x)=>n+x.amount,0);
export async function requestRefund({tx,actor,b,m,now}){
 const {o,c,p}=await lockOrder(tx,m[1],organization(tx,actor));
 forbidden(actor.owner&&trading(tx.mode,tx.gateway)&&o.mode===tx.gateway.mode);
 const entries=await refunds(tx,o.id),key=uuid(b.key).toLowerCase();
 const cause=choice(b.cause??'other','cause',['other','brand','reviewer','system','shortfall']);
 const reason=text(b.reason,'reason',300);
 const prior=entries.find(x=>x.request_key===key);
 if(prior){
  requireThat(prior.requested_by===actor.id&&prior.amount===b.amount&&prior.reason===reason&&prior.context.cause===cause,
   '다른 요청에 사용된 번호입니다.',409,'REFUND_CONFLICT');
  return {id:prior.id,state:prior.state};
 }
 requireThat(p?.approved_amount&&['paid','partial'].includes(o.state)&&!entries.some(openRefund),'환불 가능 상태를 확인하세요.');
 const amount=integer(b.amount,'amount',1,p.approved_amount-sum(entries.filter(succeeded)));
 await requireBalance(tx,o);
 const info=await context(tx,c,o,cause);
 const result=await one(tx,`INSERT INTO sale_refunds(order_id,request_key,requested_by,amount,reason,created_at,state,context)
  VALUES($1,$2,$3,$4,$5,$6,'requested',$7) RETURNING id,state`,[o.id,key,actor.id,amount,reason,now,JSON.stringify(info)]);
 await event(tx,o,'requested',actor.id,now,amount,result.id);
 return result;
}
export async function decide({tx,actor,m,b,now}){
 const {o,p,c}=await lockOrder(tx,m[1]);
 const list=await refunds(tx,o.id),f=list.find(x=>x.id===uuid(m[2]));
 forbidden(f&&f.requested_by!==actor.id);
 const action=choice(b.action,'action',['review','reject','approve','retry']);
 const retry=action==='retry';
 if(action==='approve'||retry)requirePermission(actor,'refund.execute');
 if(retry){
  requireThat(f.state==='unknown'&&Date.parse(now)-new Date(f.started_at).getTime()<86400000,'확인 중인 최근 요청만 재처리할 수 있습니다.');
  forbidden(f.operator_id===actor.id);
 }else if(!['requested','reviewing'].includes(f.state))return {state:f.state};
 const note=text(b.reason,'reason',300);
 if(!retry&&action!=='approve'){
  const state=action==='reject'?'rejected':'reviewing';
  await tx.query('UPDATE sale_refunds SET state=$2,decision=$3,operator_id=$4 WHERE id=$1',[f.id,state,note,actor.id]);
  await event(tx,o,state,actor.id,now,f.amount,f.id);
  return {state};
 }
 const {snapshot}=await one(tx,'SELECT snapshot FROM commerce_quotes WHERE id=$1',[o.quote_id]);
 if(!retry)await requireBalance(tx,o);
 if(!retry&&snapshot.refund?.spec.separate)forbidden(f.state==='reviewing'&&f.operator_id!==actor.id);
 requireThat(b.protect===true&&b.amount===f.amount&&b.campaign===c.state&&f.amount<=p.approved_amount-sum(list.filter(succeeded)),
  '최신 캠페인, 금액과 기존 참여자 보호를 확인하세요.');
 const gateway=tx.gateway;
 forbidden(trading(tx.mode,gateway)&&o.mode===gateway?.mode);
 await tx.query("UPDATE sale_refunds SET state='processing',decision=$2,operator_id=$3,started_at=coalesce(started_at,$4) WHERE id=$1",[f.id,note,actor.id,now]);
 if(retry)await event(tx,o,'retry_refund',actor.id,now,f.amount,tx.requestId);
 else await event(tx,o,'refunding',actor.id,now,f.amount,f.id);
 const version=await refundVersion(tx,o.id);
 return new AfterCommit(async db=>{
  let r;
  try{
   if(retry)r=await gateway.lookupPayment(o);
   const past=list.filter(succeeded);
   if(!retry||r?.number===o.number&&r.key===p.payment_key&&r.total===o.total&&r.balance===o.total-sum(past)
    &&r.state===(past.length?'partial':'approved')&&r.cancellations?.length===past.length
    &&past.every(v=>r.cancellations.some(x=>x.ref===v.transaction_ref&&x.amount===v.amount))){
    r=await gateway.cancelPayment(o,p,f,now);
   }
  }catch{r=undefined}
  if(await syncRefunds(db,o.id,r,now,o.mode,version))return {verified:true,state:'succeeded'};
  // A concurrent lookup may already have recorded the same cancellation.
  const {state}=await one(db,'SELECT state FROM sale_refunds WHERE id=$1',[f.id]);
  return {verified:state==='succeeded',state};
 });
}
// Compare all previous cancellation references, not just the latest difference.
export async function syncRefunds(db,id,r,now,mode,version){
 return db.transaction(async tx=>{
  const {o,p,c}=await lockOrder(tx,id,null,mode);
  if(version!==await refundVersion(tx,id))return false;
  const entries=await refunds(tx,id),past=entries.filter(succeeded),f=entries.find(x=>['processing','unknown'].includes(x.state));
  const all=r?.cancellations??[],fresh=all.filter(x=>!past.some(y=>y.transaction_ref===x.ref&&y.amount===x.amount));
  const total=sum(past)+(f?.amount??0);
  const valid=r&&r.number===o.number&&r.key===p.payment_key&&r.total===p.approved_amount&&r.balance===o.total-total
    &&r.state===(total===o.total?'cancelled':total?'partial':'approved')&&all.length===past.length+Number(!!f)
    &&new Set(all.map(x=>x.ref)).size===all.length&&fresh.length===Number(!!f);
  const x=fresh[0];
  if(!valid||f&&(!x.ref||typeof x.ref!=='string'||x.amount!==f.amount||!(Date.parse(x.at)>=+new Date(f.started_at)-60000&&Date.parse(x.at)<=Date.parse(now)+60000))){
   if(f)await tx.query("UPDATE sale_refunds SET state='unknown' WHERE id=$1",[f.id]);
   await alert(tx,o,f?'refund':'mismatch',now);
   return false;
  }
  await tx.query("UPDATE sale_alerts SET resolved_at=$2 WHERE order_id=$1 AND kind IN ('refund','mismatch')",[id,now]);
  if(!f){await compare(tx,o,now);return true}
  const full=total===o.total;
  await tx.query("UPDATE sale_refunds SET state='succeeded',completed_at=$2,transaction_ref=$3 WHERE id=$1",[f.id,x.at,x.ref]);
  await tx.query('UPDATE sale_payments SET state=$2 WHERE order_id=$1',[id,full?'cancelled':'partial']);
  await tx.query('UPDATE sale_orders SET state=$2 WHERE id=$1',[id,full?'refunded':'partial']);
  const used=!!(await oneRow(tx,'SELECT consumed_at FROM sale_rights WHERE order_id=$1',[id]))?.consumed_at;
  if(full){
   await tx.query("UPDATE coupon_claims SET state='refunded',changed_at=$2 WHERE quote_id=$1",[o.quote_id,now]);
   await tx.query('UPDATE sale_rights SET state=$2 WHERE order_id=$1',[id,used?'review_required':'revoked']);
   if(!used)await tx.query("UPDATE sale_alerts SET resolved_at=$2 WHERE order_id=$1 AND kind='publication' AND resolved_at IS NULL",[id,now]);
   if(!used&&c.state==='scheduled'){
    await tx.query("UPDATE campaigns SET state='cancelled',version=version+1 WHERE id=$1",[c.id]);
    await audit(tx,f.operator_id,c.id,'campaign.state',c.id,'모집 전 전액 취소',{from:c.state,to:'cancelled'});
   }
  }
  if(used||!['scheduled','approved','closed'].includes(c.state))await alert(tx,o,'participants',now);
  await event(tx,o,'refunded',f.operator_id,x.at,f.amount,f.id);
  await compare(tx,o,now);
  return true;
 });
}
export async function response({tx,actor,m,b,now}){
 const {o,c}=await lockOrder(tx,m[1]);
 const info=await stats(tx,c);
 const action=choice(b.action,'action',['extend','reopen','coordinate','refund','followup','stop']);
 const note=text(b.reason,'reason',300);
 requireThat(['paid','partial','promotion'].includes(o.state)&&b.version===c.version&&info.shortage>0&&b.protect===true,'미달 인원, 기존 참여자 보호 및 최신 일정을 확인하세요.');
 if(['extend','reopen'].includes(action)){
  await guard(tx,'recruitment');
  requireThat(await canApply(tx,c,o.id),'결제와 구매 권리를 확인한 뒤 모집을 재개하세요.',409,'NO_ENTITLEMENT');
  const end=date(b.end,'end');
  const q=await one(tx,'SELECT snapshot FROM commerce_quotes WHERE id=$1',[o.quote_id]);
  requireThat(c.state===(action==='extend'?'open':'closed')&&Date.parse(end)>Math.max(Date.parse(now),+new Date(c.recruit_end))&&Date.parse(end)<+new Date(c.announce_at)
   &&duration({...c,recruit_end:end})<=q.snapshot.input.days&&!info.selected&&await permittedChannels(tx,c.channels),'구매 기간과 발표 일정을 확인하세요.');
  await tx.query("UPDATE campaigns SET recruit_end=$2,state='open',version=version+1 WHERE id=$1",[c.id,end]);
 }
 if(action==='stop'){
  requireThat(c.state==='open','모집 중에만 중단할 수 있습니다.');
  await tx.query("UPDATE campaigns SET state='closed',version=version+1 WHERE id=$1",[c.id]);
 }
 await audit(tx,actor.id,c.id,'commerce.shortfall',o.id,note,{action,info});
 await event(tx,o,'shortfall_'+action,actor.id,now,0,tx.requestId);
 return {action};
}
export async function evidence({tx,actor,m,b,now}){
 const admin=actor.role==='admin';
 const {o,p}=await lockOrder(tx,m[1],admin?null:organization(tx,actor));
 forbidden(!!p?.approved_amount&&(admin||actor.owner));
 const state=admin?choice(b.state,'state',['reviewing','advised']):'requested';
 if(admin)await one(tx,'UPDATE sale_evidence SET state=$2 WHERE order_id=$1 RETURNING state',[o.id,state]);
 else await tx.query(`INSERT INTO sale_evidence SELECT $1,$2,$3,version,'requested' FROM verification_cases
 WHERE organization_id=$4 ON CONFLICT DO NOTHING`,[o.id,now,actor.id,o.organization_id]);
 await event(tx,o,'evidence_'+state,actor.id,now);
 return {state};
}
