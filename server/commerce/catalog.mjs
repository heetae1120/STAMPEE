import {trading} from './gateway.mjs';
import {audit,one} from '../records.mjs';
import {choice,integer,list,text,yes,requireThat,date,uuid,channels} from '../validation.mjs';
import {rows,secure} from '../compliance/common.mjs';
import {forbidden,oneRow} from '../auth/security.mjs';
import {requirePermission} from '../admin-permissions.mjs';

export const kinds=['visit','delivery','editorial'];
export const money=(n,k='amount')=>integer(n,k,0,1_000_000_000);
export function code(value){
  const v=text(value,'code',40);
  requireThat(/^[A-Za-z0-9_-]+$/.test(v),'코드는 영문, 숫자, 밑줄과 하이픈만 사용하세요.',422);
  return v;
}
function windowSpec(b){
  const start=b.start?date(b.start,'start'):null,end=b.end?date(b.end,'end'):null;
  requireThat(!start||!end||start<end,'판매 기간을 확인하세요.',422);
  return {start,end,active:yes(b.active,'active')};
}
export const available=(spec,now)=>spec.active&&(!spec.start||spec.start<=now)&&(!spec.end||now<spec.end);
function product(b){
  const baseCount=integer(b.baseCount,'baseCount',1,500),days=integer(b.days,'days',1,365);
  const types=list(b.kinds,'kinds',(k,f)=>choice(k,f,kinds)),allowed=list(b.channels,'channels',(k,f)=>choice(k,f,channels));
  requireThat(types.length&&allowed.length,'체험 방식과 채널을 선택하세요.',422);
  const options=list(b.options??[],'options',v=>{
    requireThat(v&&typeof v==='object','옵션을 확인하세요.',422);
    const unit=choice(v.unit,'unit',['once','quantity']);
    const id=code(v.id);
    choice(id,'option',['planning','operation','report','content']);
    return {...windowSpec(v),id,name:text(v.name,'option',80),unit,max:integer(v.max,'max',1,unit==='once'?1:100),
      amount:money(v.amount),condition:text(v.condition,'condition',200,false)};
  },4);
  requireThat(new Set(options.map(o=>o.id)).size===options.length,'같은 옵션을 중복 구성할 수 없어요.',422);
  return {...windowSpec(b),name:text(b.name,'name',80),type:code(b.type),description:text(b.description,'description',800),
    features:text(b.features,'features',700),terms:text(b.terms,'terms',1200),visible:yes(b.visible,'visible'),
    sort:integer(b.sort,'sort',0,9999),baseCount,maxCount:integer(b.maxCount,'maxCount',baseCount,500),
    days,maxDays:integer(b.maxDays,'maxDays',days,365),kinds:types,channels:allowed,
    basePrice:b.basePrice==null?null:integer(b.basePrice,'basePrice',1,1_000_000_000),
    reviewerPrice:money(b.reviewerPrice),extraDayPrice:money(b.extraDayPrice),channelPrice:money(b.channelPrice),
    tax:choice(b.tax,'tax',['included','extra']),vatBps:integer(b.vatBps,'vatBps',0,10000),
    rounding:choice(b.rounding,'rounding',['floor','half-up']),approved:yes(b.approved,'approved'),options};
}
function coupon(b){
  const method=choice(b.method,'method',['fixed','percent']);
  return {...windowSpec(b),method,value:integer(b.value,'value',1,method==='percent'?100:1_000_000_000),
    maxDiscount:money(b.maxDiscount),minimum:money(b.minimum),product:b.product?code(b.product):null,
    org:b.org?uuid(b.org):null,brand:b.brand?uuid(b.brand):null,first:yes(b.first,'first'),free:yes(b.free,'free'),
    limit:integer(b.limit,'limit',1,1000000),perOrg:integer(b.perOrg,'perOrg',1,b.limit)};
}
export const latest=(tx,family,id)=>oneRow(tx,'SELECT code,version,spec FROM commerce_versions WHERE family=$1 AND code=$2 ORDER BY version DESC LIMIT 1',[family,id]);
export const lock=(tx,name)=>tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['commerce:'+name]);
export async function saveVersion({tx,actor,b},family,validate){
  secure(tx);requirePermission(actor,'commerce.manage');
  const id=code(b.code);
  await lock(tx,family+':'+id);
  const old=await latest(tx,family,id);
  requireThat(b.version===(old?.version??0),'기준 버전이 바뀌었습니다.',409,'VERSION_CONFLICT');
  const spec=validate(b.spec??{});
  const row=await one(tx,'INSERT INTO commerce_versions(family,code,version,spec,created_by) VALUES($1,$2,$3,$4,$5) RETURNING code,version,spec',
    [family,id,b.version+1,spec,actor.id]);
  await audit(tx,actor.id,null,'commerce.'+family,id,'시험 기준 저장',{version:row.version,requestId:tx.requestId});
  return row;
}
export function edit(ctx){
  const family=choice(ctx.b.family,'family',['product','coupon']);
  return saveVersion(ctx,family,family==='product'?product:coupon);
}
export function organization(tx,actor){
  secure(tx);forbidden(actor.role==='business'&&actor.organization_id);
  return actor.organization_id;
}
export async function catalog({tx,actor,now}){
  const org=organization(tx,actor);
  const products=await rows(tx,"SELECT DISTINCT ON(code) code,version,spec FROM commerce_versions WHERE family='product' ORDER BY code,version DESC");
  const campaigns=actor.verification==='verified'?await rows(tx,`SELECT id,title,kind,quota,channels,recruit_start,recruit_end FROM campaigns
    WHERE organization_id=$1 AND NOT free_recruitment AND state='approved' ORDER BY created_at DESC`,[org]):[];
  return {products:products.filter(p=>p.spec.visible&&available(p.spec,now)).sort((a,b)=>a.spec.sort-b.spec.sort),campaigns,
    eligible:!!(actor.owner&&actor.verification==='verified'),mode:trading(tx.mode,tx.gateway)?tx.gateway.mode:'OFF'};
}
export async function history({tx}){
  secure(tx);
  return {versions:await rows(tx,'SELECT * FROM commerce_versions ORDER BY created_at DESC'),
    claims:await rows(tx,`SELECT c.code,c.version,c.organization_id,c.state,c.changed_at FROM coupon_claims c
      JOIN sale_orders o ON o.quote_id=c.quote_id WHERE length(c.code)>0 AND o.mode=$1
      ORDER BY c.changed_at DESC LIMIT 300`,[tx.gateway?.mode??'OFF'])};
}
export function examples(){
  return [['STARTER',49000,5,7],['STANDARD',79000,10,14],['PREMIUM',149000,20,14]].map(([id,price,count,days],i)=>({
    family:'product',code:id,version:0,spec:{name:id,type:id,active:true,visible:true,sort:i*10,baseCount:count,maxCount:count,days,maxDays:days,
      kinds,channels,description:'가상 모집 서비스',features:'모집, 선정, 리뷰 검수 및 결과 보고서',terms:'인원은 모집 상한입니다. 미달과 환불은 운영자가 검토합니다.',
      basePrice:price,reviewerPrice:0,extraDayPrice:0,channelPrice:0,vatBps:1000,tax:'extra',rounding:'floor',approved:true,options:[]}}));
}
export async function sample(ctx){
  forbidden(ctx.tx.mode==='test');
  for(const b of examples())await edit({...ctx,b});
  return {created:3};
}
