import {trading} from './gateway.mjs';
import {saleConversion,guard} from '../measurement.mjs';
import {stats,refunds} from './refunds.mjs';
import {resolvePeriod} from '../analytics/period.mjs';
import {randomUUID} from 'node:crypto';
import {one,audit,notify} from '../records.mjs';
import {uuid,requireThat} from '../validation.mjs';
import {rows} from '../compliance/common.mjs';
import {entitlement,permittedChannels} from '../compliance/campaigns.mjs';
import {oneRow,forbidden} from '../auth/security.mjs';
import {organization} from './catalog.mjs';
import {reprice,reserve} from './pricing.mjs';

const messages={created:'주문 생성',approved:'승인 확인',failed:'결제 실패',unknown:'결제 확인 중',promotion:'무료 권리 발급',
 expired:'주문 만료',cancelled:'주문 취소',consumed:'모집 시작',requested:'환불 요청 접수',refunding:'환불 승인',rejected:'환불 반려',refunded:'환불 완료',review:'운영 검토 필요'};
export async function event(tx,o,kind,actor,now,amount=0,ref='once'){
 const inserted=await oneRow(tx,`INSERT INTO sale_events(order_id,kind,actor_id,ref,amount,created_at) VALUES($1,$2,$3,$4,$5,$6)
   ON CONFLICT DO NOTHING RETURNING id`,[o.id,kind,actor,ref,amount,now]);
 if(!inserted)return;
 await saleConversion(tx,o,kind,now,amount,ref);
 await audit(tx,actor,null,'commerce.'+kind,o.id,'서비스 주문 처리',{amount,ref});
 if(messages[kind]){
  const key='sale:'+inserted.id;
  await notify(tx,o.buyer,'payment',o.id,(o.mode==='PRODUCTION'?'주문 ':'시험 주문 ')+o.number+' · '+messages[kind],key,
    ['approved','unknown','requested','refunded'].includes(kind)?kind:'payment');
  await tx.query("INSERT INTO delivery_attempts(template,sale_event,state) VALUES('payment',$1,'held') ON CONFLICT DO NOTHING",[inserted.id]);
  if(o.mode==='MOCK')await tx.query("INSERT INTO email_outbox VALUES($1,'payment',$2,'mock_queued',now()) ON CONFLICT DO NOTHING",[key,o.buyer]);
 }
}
export async function alert(tx,o,kind,now){
 await tx.query(`INSERT INTO sale_alerts(order_id,kind,created_at) VALUES($1,$2,$3) ON CONFLICT(order_id,kind)
  DO UPDATE SET resolved_at=NULL,created_at=$3 WHERE sale_alerts.resolved_at IS NOT NULL`,[o.id,kind,now]);
 await event(tx,o,'review',null,now,0,kind);
}
export async function buyer(tx,actor){
 const org=organization(tx,actor);
 forbidden(actor.owner&&(await entitlement(tx,org)).verified);
 requireThat(trading(tx.mode,tx.gateway),'운영 결제는 비활성 상태입니다.',403,'DISABLED');
 return org;
}
export async function approved(tx,c,now){
 if(!c.brand_id||c.state!=='approved'||+new Date(c.recruit_end)<=Date.parse(now))return false;
 const terms=await oneRow(tx,'SELECT * FROM campaign_terms WHERE campaign_id=$1 AND campaign_version=$2',[c.id,c.version-1]);
 if(!terms||!await permittedChannels(tx,c.channels))return false;
 const brand=await oneRow(tx,'SELECT * FROM brands WHERE organization_id=$1 AND id=$2 FOR SHARE',[c.organization_id,c.brand_id]);
 if(!brand||brand.profile.name!==c.details.brand)return false;
 if(c.kind!=='visit')return true;
 const venue=await oneRow(tx,'SELECT * FROM venues WHERE organization_id=$1 AND brand_id=$2 AND id=$3 FOR SHARE',[c.organization_id,c.brand_id,c.venue_id]);
 return !!(venue?.verified&&venue.profile.name===c.details.venue&&venue.profile.address===c.details.visit.address);
}
export async function issue(tx,o,now,active=true){
 const r=await oneRow(tx,`INSERT INTO sale_rights(order_id,campaign_id,organization_id,source,state,issued_at)
 VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(order_id) DO NOTHING RETURNING id`,
 [o.id,o.campaign_id,o.organization_id,o.total?o.mode:'promotion',active?'assigned':'review_required',now]);
 if(r)await event(tx,o,'issued',null,now,0,r.id);
 if(!active)await alert(tx,o,'publication',now);
}
export async function release(tx,o,state,now,actor=null){
 requireThat(o.state==='pending','결제 처리 중이거나 이미 종료된 주문입니다.');
 await tx.query('UPDATE sale_orders SET state=$2 WHERE id=$1',[o.id,state]);
 await tx.query("UPDATE coupon_claims SET state='released',changed_at=$2 WHERE quote_id=$1",[o.quote_id,now]);
 await event(tx,o,state,actor,now);
 return {id:o.id,state};
}
export async function expire(tx,now,org=null){
 const due=await rows(tx,`SELECT * FROM sale_orders WHERE state='pending' AND expires_at<=$1 AND ($2::text IS NULL OR organization_id=$2)
  AND ($3::text IS NULL OR mode=$3) ORDER BY id FOR UPDATE SKIP LOCKED`,[now,org,tx.gateway?.mode??null]);
 for(const o of due)await release(tx,o,'expired',now);
}
// The persistent journey may contain a pending order from an earlier run.
// Recheck the server's opt-in during both checkout and approval.
function allowedAmount(tx,total){
 if(tx.runtime?.privateBeta)return total===0;
 const j=tx.runtime?.journey;
 return !j||total===0||j.mockCard===true&&j.namespace==='journey_'&&tx.mode==='test'&&
   tx.runtime.mode==='test'&&!tx.runtime.hosted&&tx.gateway?.mode==='MOCK';
}
export function checkJourneyAmount(tx,total){
 requireThat(allowedAmount(tx,total),'로컬 실습에서는 0원 쿠폰만 사용할 수 있어요.',422,'PROMOTION_ONLY');
}
// A pending order can expire before the discrepancy is investigated. The hold
// belongs to the campaign and merchant mode, not just to that checkout page.
export async function paymentHold(tx,campaign){
 return !!await oneRow(tx,`SELECT 1 FROM sale_orders o JOIN sale_alerts a ON a.order_id=o.id
   WHERE o.campaign_id=$1 AND o.mode=$2 AND a.kind='unexpected_approval' AND a.resolved_at IS NULL`,
   [campaign,tx.gateway.mode]);
}
export async function requireNoHold(tx,campaign){
 requireThat(!await paymentHold(tx,campaign),'승인 내역 확인이 필요합니다. 재결제하지 말고 운영자에게 문의하세요.',409,'UNEXPECTED_APPROVAL');
}
export async function createOrder({tx,actor,b,now}){
 const org=await buyer(tx,actor);
 const q=await one(tx,'SELECT * FROM commerce_quotes WHERE id=$1 AND organization_id=$2 AND buyer=$3',[uuid(b.quote),org,actor.id]);
 requireThat(q.campaign_id&&b.accept===true&&b.amount===q.snapshot.total,'확정 금액과 구매 조건을 확인하세요.',422,'PRICE');
 checkJourneyAmount(tx,q.snapshot.total);
 const c=await one(tx,'SELECT * FROM campaigns WHERE id=$1 AND organization_id=$2 FOR UPDATE',[q.campaign_id,org]);
 const prior=await oneRow(tx,'SELECT id,state FROM sale_orders WHERE quote_id=$1 AND mode=$2',[q.id,tx.gateway.mode]);
 if(prior)return prior;
 requireThat(q.snapshot.mode===tx.gateway.mode,'결제 환경이 바뀌었어요. 견적을 다시 확인하세요.',409,'REQUOTE');
 await requireNoHold(tx,c.id);
 await guard(tx,'orders');
 requireThat(await approved(tx,c,now),'승인된 캠페인과 브랜드·매장을 확인하세요.',409,'REVIEW');
 await expire(tx,now,org);
 requireThat(!await oneRow(tx,"SELECT 1 FROM sale_orders WHERE campaign_id=$1 AND state NOT IN ('expired','cancelled','refunded')",[c.id]),'기존 주문을 확인하세요.',409,'DUPLICATE');
 const s=await reprice(tx,q,c,now);
 await reserve(tx,q);
 const o=await one(tx,`INSERT INTO sale_orders(number,quote_id,organization_id,buyer,campaign_id,mode,total,state,created_at,expires_at,accepted_at)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,least($10::timestamptz,$11::timestamptz),$9) RETURNING *`,
  ['ST_'+randomUUID(),q.id,org,actor.id,c.id,tx.gateway.mode,s.total,s.total?'pending':'promotion',now,q.expires_at,c.recruit_end]);
 await event(tx,o,'created',actor.id,now);
 if(o.total)await tx.query("INSERT INTO sale_payments(order_id,state) VALUES($1,'created')",[o.id]);
 else{
  await tx.query("UPDATE coupon_claims SET state='used',changed_at=$2 WHERE quote_id=$1",[q.id,now]);
  await event(tx,o,'promotion',actor.id,now);
  await issue(tx,o,now);
 }
 return {id:o.id,state:o.state};
}
export async function lockOrder(tx,id,org=null,mode=tx.gateway?.mode??'OFF'){
 // All writers acquire campaign first, then order and payment. Never call a gateway while locked.
 const ref=await one(tx,'SELECT campaign_id FROM sale_orders WHERE id=$1 AND ($2::text IS NULL OR organization_id=$2) AND mode=$3',[uuid(id),org,mode]);
 const c=await one(tx,'SELECT * FROM campaigns WHERE id=$1 FOR UPDATE',[ref.campaign_id]);
 const o=await one(tx,'SELECT * FROM sale_orders WHERE id=$1 FOR UPDATE',[id]);
 const p=await oneRow(tx,'SELECT * FROM sale_payments WHERE order_id=$1 FOR UPDATE',[id]);
 return {o,c,p};
}
export async function cancel({tx,actor,m,now}){
 const org=organization(tx,actor);
 forbidden(actor.owner);
 const {o}=await lockOrder(tx,m[1],org);
 if(o.state==='cancelled')return {state:o.state};
 await requireNoHold(tx,o.campaign_id);
 return release(tx,o,'cancelled',now,actor.id);
}
export async function orders({tx,actor,m,now,query}){
 const admin=actor.role==='admin';
 const org=admin?null:organization(tx,actor);
 forbidden(admin||actor.owner);
 await expire(tx,now,org);
 const mode=tx.gateway?.mode??'OFF';
 const select=`SELECT o.*,q.snapshot,p.state AS payment,p.receipt,p.approved_at,p.approved_amount,r.state AS entitlement,r.consumed_at,
   c.state AS campaign_state,c.version AS campaign_version,
   coalesce((SELECT sum(amount)::int FROM sale_refunds f WHERE f.order_id=o.id AND state='succeeded'),0) AS refunded,
   coalesce((SELECT sum(amount)::int FROM sale_refunds f WHERE f.order_id=o.id AND state NOT IN ('succeeded','rejected')),0) AS reserved,
   (SELECT f.state FROM sale_refunds f JOIN sale_events e ON e.order_id=f.order_id AND e.kind='requested' AND e.ref=f.id::text
    WHERE f.order_id=o.id ORDER BY e.id DESC LIMIT 1) AS refund,
   EXISTS(SELECT 1 FROM sale_alerts a WHERE a.order_id=o.id AND a.kind IN ('mismatch','refund') AND a.resolved_at IS NULL) AS needs_lookup,
   (SELECT state FROM sale_evidence WHERE order_id=o.id) AS evidence FROM sale_orders o JOIN commerce_quotes q ON o.quote_id=q.id
   JOIN campaigns c ON c.id=o.campaign_id LEFT JOIN sale_payments p ON p.order_id=o.id LEFT JOIN sale_rights r ON r.order_id=o.id
   WHERE ($1::text IS NULL OR o.organization_id=$1) AND o.mode=$2`;
 if(m[1]){
  const item=await one(tx,select+' AND o.id=$3',[org,mode,uuid(m[1])]);
  item.events=await rows(tx,'SELECT kind,amount,created_at FROM sale_events WHERE order_id=$1 ORDER BY id',[item.id]);
  item.refunds=(await refunds(tx,item.id)).map(({id,state,amount,reason,decision,context,created_at,completed_at})=>({id,state,amount,reason,decision,context,created_at,completed_at}));
  item.progress=await stats(tx,await one(tx,'SELECT * FROM campaigns WHERE id=$1',[item.campaign_id]));
  if(admin)item.alerts=await rows(tx,'SELECT kind,created_at FROM sale_alerts WHERE order_id=$1 AND resolved_at IS NULL',[item.id]);
  if(admin)item.hints=await rows(tx,'SELECT state,attempts,created_at FROM pg_inbox WHERE order_id=$1 ORDER BY created_at DESC LIMIT 20',[item.id]);
  item.payment_hold=await paymentHold(tx,item.campaign_id);
  item.checkout_available=!item.payment_hold&&trading(tx.mode,tx.gateway)&&item.mode===tx.gateway?.mode&&
    (item.state!=='pending'||allowedAmount(tx,item.total));
  item.refundable=item.checkout_available&&['paid','partial'].includes(item.state)&&!item.needs_lookup&&!item.reserved
    ?item.approved_amount-item.refunded:0;
  return item;
 }
 const period=resolvePeriod(query,now,'all');
 return rows(tx,`SELECT * FROM (${select}) ord WHERE ($3::timestamptz IS NULL OR created_at>=$3) AND created_at<$4
  AND ($5::text IS NULL OR snapshot->'campaign'->>'title' ILIKE '%'||$5||'%')
  AND ($6::text IS NULL OR snapshot->'product'->>'code'=$6)
  AND ($7::text IS NULL OR state=$7 OR (payment=$7 AND $7 IN ('unknown','failed','confirming','approved','created')))
  AND ($8::text IS NULL OR refund=$8) ORDER BY created_at DESC`,[org,mode,period.start,period.end,...['campaign','product','payment','refund'].map(k=>query.get(k)||null)]);
}
