import {trading} from './gateway.mjs';
import {paused} from '../measurement.mjs';
import {oneRow} from '../auth/security.mjs';
import {audit} from '../records.mjs';
import {requireThat} from '../validation.mjs';
import {approved,buyer,alert,event,lockOrder,paymentHold} from './orders.mjs';
import {publicationAllowed,entitlement} from '../compliance/campaigns.mjs';
import {catalog} from '../compliance/policies.mjs';
import {duration} from './pricing.mjs';

export async function permit(tx,c,next,now,id){
 if(c.free_recruitment)return false;
 if(['scheduled','open'].includes(next)&&await paused(tx,'recruitment'))return false;
 const o=await oneRow(tx,`SELECT o.*,q.snapshot,r.state AS right_state,p.approved_amount FROM sale_orders o
   JOIN commerce_quotes q ON q.id=o.quote_id JOIN sale_rights r ON r.order_id=o.id
   LEFT JOIN sale_payments p ON p.order_id=o.id WHERE o.campaign_id=$1 AND o.organization_id=$2
   AND o.state IN ('paid','partial','promotion') AND ($3::uuid IS NULL OR o.id=$3) AND o.mode=$4 FOR UPDATE OF o,r`,[c.id,c.organization_id,id??null,tx.gateway?.mode]);
 if(!o)return false;
 // A missed reservation never delivered recruitment. Close it without
 // consuming the purchase or issuing an automatic refund.
 if(next==='closed'&&c.state==='scheduled'&&Date.parse(now)>=+new Date(c.recruit_end)){
  if(!trading(tx.mode,tx.gateway)||o.right_state!=='assigned')return false;
  await tx.query("UPDATE sale_rights SET state='review_required' WHERE order_id=$1",[o.id]);
  await alert(tx,o,'publication',now);
  return true;
 }
 const {input,campaign,product,policies,coupon}=o.snapshot;
 const current=await catalog(tx);
 const valid=o.mode===tx.gateway?.mode&&trading(tx.mode,tx.gateway)&&o.right_state==='assigned'
  &&!await paymentHold(tx,c.id)
  &&(o.total?o.total===o.approved_amount:o.state==='promotion'&&coupon?.spec.free)
  &&['approved','scheduled'].includes(c.state)&&campaign.version+(c.state==='scheduled'?1:0)===c.version
  &&campaign.brand===c.brand_id&&campaign.venue===c.venue_id&&campaign.id===c.id&&input.kind===c.kind
  &&input.count===c.quota&&c.quota<=product.spec.maxCount&&duration(c)<=input.days
  &&+new Date(c.recruit_start)===Date.parse(campaign.start)&&+new Date(c.recruit_end)===Date.parse(campaign.end)
  &&c.channels.length===input.channels.length&&c.channels.every(k=>input.channels.includes(k))
  &&!await oneRow(tx,"SELECT 1 FROM sale_alerts WHERE order_id=$1 AND kind IN ('mismatch','refund') AND resolved_at IS NULL",[o.id])
  &&policies.length===5&&policies.every(x=>current.some(y=>x.policy===y.policy&&x.version===y.version))&&product.spec.approved
  &&!await oneRow(tx,"SELECT 1 FROM sale_refunds WHERE order_id=$1 AND state NOT IN ('succeeded','rejected')",[o.id])
  &&publicationAllowed(await entitlement(tx,c.organization_id))
  &&await approved(tx,{...c,state:'approved',version:campaign.version},now);
 if(!valid){await alert(tx,o,'publication',now);return false}
 if(next==='open'){
  await tx.query("UPDATE sale_rights SET state='consumed',consumed_at=$2 WHERE order_id=$1",[o.id,now]);
  await event(tx,o,'consumed',null,now);
 }
 await tx.query("UPDATE sale_alerts SET resolved_at=$2 WHERE order_id=$1 AND kind='publication'",[o.id,now]);
 return true;
}
export async function publish({tx,actor,m,now}){
 const {o,c}=await lockOrder(tx,m[1],await buyer(tx,actor));
 // A stale browser must not reopen the publication alert of a settled order.
 requireThat(['paid','partial','promotion'].includes(o.state),'모집 권리가 있는 주문을 확인하세요.');
 if(c.state!=='approved'){
  if(['scheduled','open'].includes(c.state))requireThat(false,'이미 공개된 캠페인입니다.');
  await alert(tx,o,'publication',now);
  return {blocked:true};
 }
 const next=Date.parse(now)<+new Date(c.recruit_start)?'scheduled':'open';
 if(!await permit(tx,c,next,now,o.id))return {blocked:true};
 await tx.query('UPDATE campaigns SET state=$2,version=version+1,published_at=$3 WHERE id=$1',[c.id,next,now]);
 await audit(tx,actor.id,c.id,'campaign.state',c.id,'구매 후 공개 요청',{from:c.state,to:next,order:o.id});
 return {state:next};
}
export async function canApply(tx,c,orderId=null){
 return !c.free_recruitment&&trading(tx.mode,tx.gateway)&&!await paymentHold(tx,c.id)&&publicationAllowed(await entitlement(tx,c.organization_id))&&!!await oneRow(tx,`SELECT 1 FROM sale_rights r
 JOIN sale_orders o ON o.id=r.order_id WHERE r.campaign_id=$1 AND r.state='consumed' AND o.mode=$2 AND o.state IN ('paid','partial','promotion')
 AND ($3::uuid IS NULL OR o.id=$3)
 AND NOT EXISTS(SELECT 1 FROM sale_alerts a WHERE a.order_id=o.id AND a.kind IN ('refund','mismatch') AND a.resolved_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM sale_refunds f WHERE f.order_id=o.id AND f.state IN ('processing','unknown'))`,[c.id,tx.gateway.mode,orderId]);
}
