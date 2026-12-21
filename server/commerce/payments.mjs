import {trading} from './gateway.mjs';
import {guard} from '../measurement.mjs';
import {refundVersion,syncRefunds} from './refunds.mjs';
import {compare} from './finance.mjs';
import {AfterCommit} from '../http-results.mjs';
import {one} from '../records.mjs';
import {requireThat,uuid} from '../validation.mjs';
import {oneRow,forbidden} from '../auth/security.mjs';
import {entitlement} from '../compliance/campaigns.mjs';
import {organization} from './catalog.mjs';
import {alert,approved,buyer,checkJourneyAmount,event,issue,lockOrder,release,requireNoHold} from './orders.mjs';
import {reprice} from './pricing.mjs';
import {validKey} from './gateway.mjs';

async function before(tx,o,c,now){
 checkJourneyAmount(tx,o.total);
 await requireNoHold(tx,c.id);
 await guard(tx,'payment');
 requireThat(o.mode===tx.gateway.mode&&o.state==='pending'&&Date.parse(now)<+new Date(o.expires_at),'현재 결제할 수 없는 주문입니다.');
 requireThat(await approved(tx,c,now),'캠페인 승인 조건을 다시 확인하세요.');
 const q=await one(tx,'SELECT * FROM commerce_quotes WHERE id=$1',[o.quote_id]);
 await reprice(tx,q,c,now,true);
}
export async function checkout({tx,actor,m,now}){
 const {o,c}=await lockOrder(tx,m[1],await buyer(tx,actor));
 forbidden(o.buyer===actor.id);
 await before(tx,o,c,now);
 return tx.gateway.prepareCheckout(o);
}
export async function confirm({tx,actor,b,now}){
 const org=await buyer(tx,actor);
 requireThat(typeof b.orderId==='string'&&b.orderId.length<60,'주문번호를 확인하세요.',422);
 const ref=await one(tx,'SELECT id FROM sale_orders WHERE number=$1 AND organization_id=$2 AND buyer=$3',[b.orderId,org,actor.id]);
 const {o,c,p}=await lockOrder(tx,ref.id,org);
 const gateway=tx.gateway;
 requireThat(p&&o.mode===gateway.mode&&o.total===b.amount&&validKey(b.paymentKey)
   &&(gateway.mode!=='MOCK'||b.paymentKey==='mock_'+o.id),'결제 정보가 일치하지 않습니다.',422,'PAYMENT_DETAILS');
 if(p.payment_key){
  requireThat(p.payment_key===b.paymentKey,'기존 거래를 먼저 확인하세요.');
  return {id:o.id,state:o.state};
 }
 if(o.state==='expired')return {id:o.id,state:o.state};
 if(o.state==='pending'&&Date.parse(now)>=+new Date(o.expires_at))return release(tx,o,'expired',now);
 await before(tx,o,c,now);
 await tx.query("UPDATE sale_orders SET state='processing' WHERE id=$1",[o.id]);
 p.payment_key=b.paymentKey;
 await tx.query("UPDATE sale_payments SET state='confirming',payment_key=$2,started_at=$3 WHERE order_id=$1",[o.id,p.payment_key,now]);
 await event(tx,o,'confirming',actor.id,now);
 return new AfterCommit(async db=>{
   let result;
   try{result=await gateway.confirmPayment(o,p,now)}catch{result={state:'unknown'}}
   return finish(db,o.id,result,now,actor.id,o.mode);
 });
}
export function matches(o,p,r){
 return r&&r.number===o.number&&r.key===p.payment_key&&r.total===o.total&&Number.isSafeInteger(r.balance)&&r.balance>=0&&r.balance<=o.total;
}
// A contradictory denial must not release the order for another charge.
function confirmedFailure(o,p,r){
 return r?.state==='failed'&&matches(o,p,r)&&r.balance===o.total&&r.approvedAt==null&&
  (r.cancellations==null||Array.isArray(r.cancellations)&&r.cancellations.length===0);
}
async function finish(db,id,r,now,actor,mode){
 return db.transaction(async tx=>{
  const {o,c,p}=await lockOrder(tx,id,null,mode);
  if(o.state!=='processing')return {id,state:o.state};
  if(confirmedFailure(o,p,r)){
   await tx.query("UPDATE sale_payments SET state='failed' WHERE order_id=$1",[id]);
   await tx.query("UPDATE sale_orders SET state='cancelled' WHERE id=$1",[id]);
   await tx.query("UPDATE coupon_claims SET state='released',changed_at=$2 WHERE quote_id=$1",[o.quote_id,now]);
   await event(tx,o,'failed',actor,now);
   await tx.query("UPDATE sale_alerts SET resolved_at=$2 WHERE order_id=$1 AND kind='payment' AND resolved_at IS NULL",[id,now]);
   return {id,state:'cancelled'};
  }
  const at=+new Date(r?.approvedAt);
  if(!matches(o,p,r)||r.state!=='approved'||r.balance!==o.total||r.cancellations?.length||!Number.isFinite(at)||at<+new Date(o.created_at)-60000||at>Date.parse(now)+60000){
   await tx.query("UPDATE sale_payments SET state='unknown' WHERE order_id=$1",[id]);
   await event(tx,o,'unknown',actor,now);
   await alert(tx,o,'payment',now);
   return {id,state:'processing'};
  }
  await tx.query(`UPDATE sale_payments SET state='approved',approved_amount=$2,approved_at=$3,receipt=$4 WHERE order_id=$1`,[id,o.total,r.approvedAt,r.receipt??null]);
  await tx.query("UPDATE sale_orders SET state='paid' WHERE id=$1",[id]);
  await tx.query("UPDATE coupon_claims SET state='used',changed_at=$2 WHERE quote_id=$1",[o.quote_id,now]);
  const active=at<+new Date(o.expires_at)&&(await entitlement(tx,o.organization_id)).verified&&await approved(tx,c,now);
  await event(tx,o,'approved',actor,r.approvedAt,o.total,p.operation);
  await issue(tx,o,now,active);
  if(await oneRow(tx,'SELECT 1 FROM sale_statements WHERE order_id=$1',[id]))await compare(tx,o,now);
  await tx.query("UPDATE sale_alerts SET resolved_at=$2 WHERE order_id=$1 AND kind='payment'",[id,now]);
  return {id,state:'paid'};
 });
}
export async function reconcile(db,gateway,id,now,actor=null){
 const mode=gateway?.mode;
 const {o,p,version}=await db.transaction(async tx=>{
  const locked=await lockOrder(tx,id,null,mode);
  return {...locked,version:locked.p?.approved_amount?await refundVersion(tx,id):null};
 });
 if(!p)return {id,state:o.state,verified:false};
 let r;
 try{r=await gateway.reconcilePayment(o)}catch{r={state:'unknown'}}
 if(o.state==='processing'){
  const result=await finish(db,id,r,now,actor,mode);
  return {...result,verified:result.state!=='processing'};
 }
 if(o.state==='pending'||!p.payment_key||!p.approved_amount){
  if(['approved','partial'].includes(r?.state)){
   return db.transaction(async tx=>{
    // An approval might have started or finished while we were awaiting the PG.
    const current=await lockOrder(tx,id,null,mode);
    if(!current.p.approved_amount&&current.o.state!=='processing')await alert(tx,current.o,'unexpected_approval',now);
    return {id,state:current.o.state,verified:false};
   });
  }
  return {id,state:o.state,verified:confirmedFailure(o,p,r)};
 }
 const verified=await syncRefunds(db,id,r,now,mode,version);
 const updated=await one(db,'SELECT state FROM sale_orders WHERE id=$1',[id]);
 return {id,state:updated.state,verified};
}
export async function recover({tx,actor,m,now}){
 const org=actor.role==='admin'?null:organization(tx,actor);
 forbidden(!org||actor.owner);
 const {o}=await lockOrder(tx,m[1],org);
 forbidden(trading(tx.mode,tx.gateway)&&o.mode===tx.gateway?.mode);
 await event(tx,o,'lookup',actor.id,now,0,tx.requestId);
 return new AfterCommit(async db=>{
  const result=await reconcile(db,tx.gateway,o.id,now,actor.id);
  if(result.verified)await db.transaction(async t=>{
   await t.query("UPDATE pg_inbox SET state='done' WHERE order_id=$1 AND state='failed'",[o.id]);
   await t.query("UPDATE sale_alerts SET resolved_at=$2 WHERE order_id=$1 AND kind='webhook'",[o.id,now]);
  });
  return result;
 });
}
export async function processHint(db,gateway,digest,now){
 const row=await oneRow(db,`UPDATE pg_inbox SET attempts=attempts+1,retry_at=now()+interval '30 seconds'
 WHERE digest=$1 AND state='waiting' AND retry_at<=now() RETURNING *`,[digest]);
 if(!row)return;
 let result;
 try{result=await reconcile(db,gateway,row.order_id,now)}catch{}
 const state=result?.verified?'done':row.attempts>=4?'failed':'waiting';
 await db.transaction(async tx=>{
  const write=await tx.query(`UPDATE pg_inbox SET state=$2 WHERE digest=$1 AND attempts=$3 AND state='waiting' RETURNING digest`,[digest,state,row.attempts]);
  if(!write.rows.length)return;
  if(state==='failed')await alert(tx,await one(tx,'SELECT * FROM sale_orders WHERE id=$1',[row.order_id]),'webhook',now);
 });
}
export async function webhook(db,gateway,raw,headers,now){
 const hint=gateway?.verifyWebhook?.(raw,headers,now);
 requireThat(hint,'지원하지 않는 알림입니다.',400,'HOOK');
 await db.transaction(async tx=>{
  const o=await oneRow(tx,`SELECT o.id,o.total,p.payment_key FROM sale_orders o JOIN sale_payments p ON p.order_id=o.id
   WHERE number=$1 AND mode=$2`,[hint.number,gateway.mode]);
  const ok=o&&o.total===hint.total&&(!o.payment_key||o.payment_key===hint.key);
  return oneRow(tx,`INSERT INTO pg_inbox(digest,order_id,kind,state) VALUES($1,$2,'payment',$3)
   ON CONFLICT DO NOTHING RETURNING state`,[hint.digest,o?.id??null,ok?'waiting':'ignored']);
 });
 // Durable acknowledgement. Only commerceTick may contact the PG for a hint.
 return {received:true};
}
