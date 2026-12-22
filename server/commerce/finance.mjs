import {trading} from './gateway.mjs';
import {audit,one,notify} from '../records.mjs';
import {can,requirePermission} from '../admin-permissions.mjs';
import {choice,requireThat,uuid} from '../validation.mjs';
import {resolvePeriod,kstDateText} from '../analytics/period.mjs';
import {rows,secure} from '../compliance/common.mjs';
import {oneRow,forbidden} from '../auth/security.mjs';
import {money,code} from './catalog.mjs';
import {alert,lockOrder} from './orders.mjs';

const categories=['fee','labor','reward','shipping','support','campaign','acquisition','other'];
const pct=(a,b)=>b?Math.round(a/b*10000)/100:null;
function day(d){
 requireThat(typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d),'정산 날짜를 확인하세요.',422);
 return d;
}
export function diagnostic(env=process.env){
 return {implementation:'TEST',mock:'LOCAL_VERIFIED',testKeys:['TOSS_CLIENT_KEY','TOSS_SECRET_KEY'].every(k=>env[k]?.startsWith('test_')),
   externalVerified:false,review:'pending',production:false,ready:false,productionVerified:false};
}
export async function cost({tx,actor,b,m,now}){
 secure(tx);
 const {o,p}=await lockOrder(tx,m[1]);
 forbidden(p?.approved_amount&&trading(tx.mode,tx.gateway)&&o.mode===tx.gateway?.mode);
 const category=choice(b.category,'category',categories),basis=choice(b.basis,'basis',['actual','estimated']);
 const result=await oneRow(tx,`INSERT INTO sale_costs VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,
 [uuid(b.key),o.id,category,money(b.amount),basis,actor.id,now]);
 requireThat(result,'이미 등록된 원가입니다.');
 await audit(tx,actor.id,null,'commerce.cost',o.id,'직접 비용 등록',{id:result.id,category,basis});
 await compare(tx,o,now);
 return result;
}
export async function statements({tx,actor,b,now}){
 secure(tx);
 const list=b.rows;
 requireThat(Array.isArray(list)&&list.length>0&&list.length<=100&&list.every(x=>typeof x?.number==='string'&&/^ST_[a-f0-9-]{36}$/.test(x.number))&&
   new Set(list.map(x=>x.number)).size===list.length,'주문별 누적 정산 자료를 확인하세요.',422);
 const orders=await rows(tx,'SELECT * FROM sale_orders WHERE number=ANY($1) AND mode=$2 ORDER BY campaign_id,id',[list.map(x=>x.number),tx.gateway?.mode]);
 requireThat(orders.length===list.length,'미등록 주문이 포함되어 있습니다.',422);
 for(const order of orders){
  const {o}=await lockOrder(tx,order.id);
  const x=list.find(x=>x.number===o.number);
  forbidden(trading(tx.mode,tx.gateway)&&o.mode===tx.gateway?.mode&&o.total>0&&x.mode===o.mode);
  const receipt=x.actual===null;
  requireThat(receipt?x.received===null:day(x.received)<=kstDateText(Date.parse(now)),'실제 정산일을 확인하세요.',422);
  const s=await oneRow(tx,`INSERT INTO sale_statements(reference,order_id,approved,cancelled,fee,expected,actual,due_date,received_date,created_at,imported_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING RETURNING id`,
    [code(x.reference),o.id,money(x.approved),money(x.cancelled),money(x.fee),money(x.expected),receipt?null:money(x.actual),day(x.due),x.received,now,actor.id]);
  requireThat(s,'중복 정산 자료입니다.');
  await audit(tx,actor.id,null,'commerce.statement',o.id,'누적 정산 자료 등록',{id:s.id});
  await compare(tx,o,now);
 }
 return {count:list.length};
}
export async function statementHistory({tx,actor,m}){
 secure(tx);
 requirePermission(actor,'finance.read');
 requirePermission(actor,'finance.cost');
 const order=await one(tx,'SELECT id FROM sale_orders WHERE id=$1 AND mode=$2',[uuid(m[1]),tx.gateway?.mode]);
 return rows(tx,`SELECT reference,approved,cancelled,fee,expected,actual,due_date::text,received_date::text,created_at
  FROM sale_statements WHERE order_id=$1 ORDER BY id DESC`,[order.id]);
}
async function portfolio(tx,mode,start,end,id=null){
 return rows(tx,`SELECT o.id,o.number,o.campaign_id,o.state,o.total,p.approved_amount,r.state AS entitlement,
  (SELECT coalesce(sum(f.amount),0)::int FROM sale_refunds f WHERE f.order_id=o.id AND f.state='succeeded') AS refunded,
  s.approved,s.cancelled,s.fee,s.expected,s.actual,s.due_date::text,s.received_date::text,s.reference,c.title
  FROM sale_orders o JOIN campaigns c ON c.id=o.campaign_id JOIN sale_payments p ON o.id=p.order_id
  LEFT JOIN sale_rights r ON r.order_id=o.id
  LEFT JOIN LATERAL (SELECT * FROM sale_statements WHERE order_id=o.id ORDER BY id DESC LIMIT 1) s ON true
  WHERE o.mode=$1 AND ($2::timestamptz IS NULL OR o.created_at>=$2) AND ($3::timestamptz IS NULL OR o.created_at<$3)
   AND ($4::uuid IS NULL OR o.id=$4) ORDER BY o.created_at DESC`,[mode,start,end,id]);
}
function reconcile(row,costs){
 const errors=[];
 const net=(row.approved_amount??0)-row.refunded;
 const fees=costs.filter(x=>x.category==='fee'&&x.basis==='actual');
 const sum=items=>items.reduce((n,x)=>n+x.amount,0);
 if(row.approved_amount&&!row.entitlement)errors.push('권리 누락');
 if(row.reference){
   if(!row.approved_amount&&row.approved)errors.push('내부 승인 누락');
   if(row.approved_amount&&!row.approved)errors.push('PG 승인 누락');
   if(row.approved!==(row.approved_amount??0))errors.push(row.approved>row.total?'중복 승인 의심':'승인 차이');
   if(row.cancelled!==row.refunded)errors.push(row.cancelled>row.refunded?'누락 또는 중복 환불 의심':'PG 환불 차이');
   if(row.approved-row.cancelled-row.fee!==row.expected||fees.length&&sum(fees)!==row.fee)errors.push('수수료 차이');
   if(row.actual!==null&&row.actual!==row.expected)errors.push('입금 차이');
 }
 const direct=categories.map(k=>{
   if(k==='fee'&&row.reference)return {category:k,amount:row.fee,basis:'actual'};
   const items=costs.filter(x=>x.category===k);
   const actual=items.filter(x=>x.basis==='actual');
   return {category:k,amount:items.length?sum(actual.length?actual:items):null,basis:actual.length?'actual':'estimated'};
 });
 const complete=direct.every(x=>x.amount!==null);
 return {...row,net,errors,match:errors.length?'차이 확인':row.actual===null?'미확인':'일치',
   difference:row.actual===null?null:row.actual-row.expected,direct,
   estimated:direct.some(x=>x.basis==='estimated'),contribution:!errors.length&&complete?net-sum(direct):null};
}
export async function compare(tx,o,now){
 const [row]=await portfolio(tx,o.mode,null,null,o.id);
 const costs=await rows(tx,'SELECT * FROM sale_costs WHERE order_id=$1',[o.id]);
 if(!row)return;
 if(!reconcile(row,costs).errors.length){
  await tx.query("UPDATE sale_alerts SET resolved_at=$2 WHERE order_id=$1 AND kind='settlement' AND resolved_at IS NULL",[o.id,now]);
  return;
 }
 await alert(tx,o,'settlement',now);
 const staff=await rows(tx,`SELECT DISTINCT a.account_id FROM admin_role_assignments a JOIN admin_roles r ON r.id=a.role_id
   JOIN members m ON m.account_id=a.account_id WHERE 'finance.reconcile'=ANY(r.permissions) AND m.status='ACTIVE'`);
 for(const {account_id:id} of staff){
  const key='statement:'+o.id+':'+row.reference+':'+id;
  await notify(tx,id,'payment',o.id,o.mode==='PRODUCTION'?'정산 차이 확인 필요':'시험 정산 차이 확인 필요',key);
  await tx.query("INSERT INTO email_outbox VALUES($1,'payment',$2,'mock_queued',now()) ON CONFLICT DO NOTHING",[key,id]);
 }
}
function breakdown(items,get){
 const groups=new Map();
 for(const x of items){
  const key=get(x),v=groups.get(key)??{label:key,count:0,amount:0};
  v.count+=x.quantity??1;v.amount+=x.amount;
  groups.set(key,v);
 }
 return [...groups.values()];
}
export async function finance({tx,actor,query,now}){
 secure(tx);
 const mode=tx.gateway?.mode??'OFF';
 const period=resolvePeriod(query,now);
 const events=await rows(tx,`SELECT e.amount,e.kind,q.snapshot FROM sale_events e JOIN sale_orders o ON e.order_id=o.id
   JOIN commerce_quotes q ON o.quote_id=q.id WHERE o.mode=$1 AND ($2::timestamptz IS NULL OR e.created_at>=$2)
   AND e.created_at<$3 AND e.kind IN ('approved','promotion','failed','refunded')`,[mode,period.start,period.end]);
 const paid=events.filter(x=>x.kind==='approved'),failed=events.filter(x=>x.kind==='failed').length;
 const gross=paid.reduce((n,e)=>n+e.amount,0);
 const refunded=events.reduce((n,e)=>n+(e.kind==='refunded'?e.amount:0),0);
 const total=k=>paid.reduce((n,e)=>n+e.snapshot[k],0);
 const brands=breakdown(paid,x=>x.snapshot.campaign.brand);
 const summary={gross,refunded,net:gross-refunded,supply:total('supply'),vat:total('vat'),discount:total('discount'),
  orders:paid.length,free:events.filter(x=>x.kind==='promotion').length,success:paid.length,failed,
  average:paid.length?Math.round(gross/paid.length):null,repurchase:pct(brands.filter(b=>b.count>1).length,brands.length),
  failureRate:pct(failed,failed+paid.length),refundRate:pct(refunded,gross)};
 const result={mode,period,summary,brands,products:breakdown(paid,x=>x.snapshot.product.code),
   options:breakdown(paid.flatMap(x=>x.snapshot.lines.filter(l=>l.id)),x=>x.label),diagnostic:diagnostic()};
 if(can(actor,'finance.reconcile')&&can(actor,'finance.cost')){
  const orders=await portfolio(tx,mode,period.start,period.end);
  const costs=await rows(tx,'SELECT * FROM sale_costs WHERE order_id=ANY($1)',[orders.map(x=>x.id)]);
  result.settlements=orders.map(row=>reconcile(row,costs.filter(x=>x.order_id===row.id)));
  if(can(actor,'cost.read')){
   result.operating=await rows(tx,`SELECT category,basis,sum(amount)::bigint::text AS amount FROM operational_cost_records
     WHERE payer='stampy' AND ($1::timestamptz IS NULL OR month>=date_trunc('month',$1::timestamptz AT TIME ZONE 'Asia/Seoul'))
     AND month<($2::timestamptz AT TIME ZONE 'Asia/Seoul') GROUP BY category,basis`,[period.start,period.end]);
   result.redemptions=await one(tx,`SELECT sum(cost) AS stamps,sum(unit_cost) AS known,count(*) FILTER(WHERE unit_cost IS NULL) AS missing
     FROM reward_redemptions WHERE status='fulfilled' AND ($1::timestamptz IS NULL OR updated_at>=$1) AND updated_at<$2`,[period.start,period.end]);
  }
 }
 return result;
}
