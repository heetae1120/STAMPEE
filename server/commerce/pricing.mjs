import {conversion} from '../measurement.mjs';
import {isDeepStrictEqual} from 'node:util';
import {one} from '../records.mjs';
import {choice,integer,list,requireThat,uuid} from '../validation.mjs';
import {forbidden} from '../auth/security.mjs';
import {currentPolicy} from '../compliance/policies.mjs';
import {latest,lock,code,money,organization,available} from './catalog.mjs';
import {times} from '../business-services.mjs';

const div=(n,d,rounding)=>Number((BigInt(n)+(rounding==='half-up'?BigInt(d)/2n:0n))/BigInt(d));
export const duration=c=>Math.ceil((Date.parse(c.recruit_end)-Date.parse(c.recruit_start))/86400000);
export function calculate(product,b,coupon,now){
 const s=product.spec;
 const input={product:product.code,kind:choice(b.kind,'kind',s.kinds),count:integer(b.count,'count',1,s.maxCount),
  days:integer(b.days,'days',1,s.maxDays),channels:list(b.channels,'channels',(v,k)=>choice(v,k,s.channels),4).sort(),
  options:list(b.options??[],'options',o=>({id:code(o?.id),quantity:integer(o?.quantity,'quantity',1,100)}),4),coupon:coupon?.code??''};
 requireThat(input.channels.length&&new Set(input.options.map(o=>o.id)).size===input.options.length,'채널과 중복 옵션을 확인하세요.',422);
 const lines=[{label:'기본 서비스',amount:s.basePrice},
  {label:'추가 모집 인원',amount:times(s.reviewerPrice,Math.max(0,input.count-s.baseCount))},
  {label:'모집 기간 연장',amount:times(s.extraDayPrice,Math.max(0,input.days-s.days))},
  {label:'추가 채널',amount:times(s.channelPrice,input.channels.length-1)}];
 for(const o of input.options){
  const option=s.options.find(x=>x.id===o.id);
  requireThat(option&&available(option,now)&&o.quantity<=option.max,'사용할 수 없는 옵션입니다.',422);
  lines.push({...o,label:option.name,amount:times(option.amount,o.quantity)});
 }
 const subtotal=money(lines.reduce((total,line)=>total+line.amount,0));
 const rule=coupon?.spec;
 if(rule)requireThat(subtotal>=rule.minimum,'쿠폰 최소 구매액을 확인하세요.',422);
 const discount=rule?Math.min(subtotal,rule.maxDiscount,rule.method==='percent'?div(subtotal*rule.value,100,s.rounding):rule.value):0;
 const net=subtotal-discount;
 const vat=div(net*s.vatBps,s.tax==='included'?10000+s.vatBps:10000,s.rounding);
 const supply=s.tax==='included'?net-vat:net;
 const total=s.basePrice==null||!s.approved?null:money(supply+vat);
 requireThat(total!==0||rule?.free,'0원 구매에는 무료 프로모션 승인이 필요해요.',422);
 return {input,product,coupon,lines,subtotal,discount,supply,vat,total,currency:'KRW'};
}
async function capacity(tx,org,coupon,ignore){
 const row=await one(tx,`SELECT count(*) FILTER(WHERE c.code=$1)::int AS used,
  count(*) FILTER(WHERE c.code=$1 AND organization_id=$2)::int AS own,
  count(*) FILTER(WHERE organization_id=$2)::int AS purchases,
  count(*) FILTER(WHERE organization_id=$2 AND state='reserved' AND (v.spec->>'first')::boolean)::int AS waiting
  FROM coupon_claims c LEFT JOIN commerce_versions v ON v.family='coupon' AND v.code=c.code AND v.version=c.version
  WHERE state<>'released' AND c.quote_id IS DISTINCT FROM $3::uuid
  AND EXISTS(SELECT 1 FROM sale_orders o WHERE o.quote_id=c.quote_id AND o.mode=$4)`,
  [coupon?.code??'',org,ignore??null,tx.gateway?.mode??'OFF']);
 const s=coupon?.spec;
 requireThat(!row.waiting&&(!s||row.used<s.limit&&row.own<s.perOrg&&(!s.first||!row.purchases)),
  '첫 구매 조건이나 쿠폰 사용 한도를 확인하세요.',409,'COUPON_LIMIT');
}
export async function compute(tx,org,b,c,now,ignore){
 const id=code(b.product);
 await lock(tx,'product:'+id);
 const product=await latest(tx,'product',id);
 requireThat(product?.spec.visible&&available(product.spec,now),'판매 중인 상품을 선택하세요.',409,'SALE_STOPPED');
 let coupon=null;
 if(b.coupon){
  const key=code(b.coupon);
  await lock(tx,'coupon:'+key);
  coupon=await latest(tx,'coupon',key);
  const s=coupon?.spec;
  requireThat(s&&available(s,now)&&(!s.org||s.org===org)&&(!s.brand||s.brand===c?.brand_id)&&(!s.product||s.product===id),'쿠폰 적용 조건을 확인하세요.',422,'COUPON');
 }
 await capacity(tx,org,coupon,ignore);
 const pricing=calculate(product,c?{...b,count:c.quota,kind:c.kind,days:duration(c),channels:c.channels}:b,coupon,now);
 const policies=[];
 for(const key of ['brand','campaign','refund','shortfall','service']){
  const {policy,version,title,body}=await currentPolicy(tx,key);
  policies.push({policy,version,title,body});
 }
 return {...pricing,mode:tx.gateway?.mode??'OFF',policies,refund:await latest(tx,'refund','DEFAULT')??null,
  campaign:c?{id:c.id,title:c.title,version:c.version,brand:c.brand_id,venue:c.venue_id,start:c.recruit_start,end:c.recruit_end}:null};
}
export async function quote({tx,actor,b,now}){
 const org=organization(tx,actor);
 requireThat(!tx.runtime?.freeRecruitment,'무료 모집에는 견적이 필요하지 않아요.',409,'FREE_RECRUITMENT');
 const c=b.campaign?await one(tx,"SELECT * FROM campaigns WHERE id=$1 AND organization_id=$2 AND state='approved'",[uuid(b.campaign),org]):null;
 requireThat(!c?.free_recruitment,'무료 모집은 주문할 수 없어요.',409,'FREE_RECRUITMENT');
 if(c)forbidden(actor.verification==='verified'&&actor.owner);
 const snapshot=await compute(tx,org,b,c,now);
 const quote=await one(tx,`INSERT INTO commerce_quotes(organization_id,buyer,campaign_id,snapshot,created_at,expires_at)
  VALUES($1,$2,$3,$4,$5,$5::timestamptz+interval '15 minutes') RETURNING id,snapshot,expires_at`,
  [org,actor.id,c?.id??null,snapshot,now]);
 await conversion(tx,actor.id,'quote_generated',{campaign:c?.id,product:snapshot.product.code,key:quote.id});
 return quote;
}
export async function reprice(tx,q,c,now,reserved=false){
 requireThat(+new Date(q.expires_at)>Date.parse(now),'견적 기한이 지나 새 견적이 필요해요.',409,'QUOTE_EXPIRED');
 await lock(tx,'buyer:'+q.organization_id);
 const computed=await compute(tx,q.organization_id,q.snapshot.input,c,now,reserved?q.id:null);
 // Previously accepted orders already bind the mode in sale_orders. Unused
 // quotes from before this field was added require a fresh price confirmation.
 if(reserved&&!Object.hasOwn(q.snapshot,'mode'))delete computed.mode;
 requireThat(computed.total!==null&&isDeepStrictEqual(JSON.parse(JSON.stringify(computed)),q.snapshot),
  '조건 또는 금액이 바뀌었습니다. 견적을 다시 확인하세요.',409,'REQUOTE');
 return computed;
}
export async function reserve(tx,q){
 const coupon=q.snapshot.coupon;
 await tx.query("INSERT INTO coupon_claims(quote_id,organization_id,code,version,state) VALUES($1,$2,$3,$4,'reserved')",
  [q.id,q.organization_id,coupon?.code??'',coupon?.version??0]);
}
