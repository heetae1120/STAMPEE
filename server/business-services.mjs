
import { admin } from './campaigns.mjs';
import { one } from './records.mjs';
import { channels, choice, integer, invalid, list, requireThat, text, yes } from './validation.mjs';

const kinds=['visit','delivery','editorial'];
const options={supportPrices:['standard','managed'],productionPrices:['standard','extended'],servicePrices:['none','brief']};
const price=(value,key)=>value==null?null:integer(value,key,0,100000000);
export async function products(tx,all=false) {
  const rows=(await tx.query('SELECT * FROM service_products WHERE active OR $1 ORDER BY sort_order,id',[all])).rows;
  return rows;
}
export async function updateProduct(tx,actor,id,b) {
  admin(actor);
  const old=await one(tx,'SELECT * FROM service_products WHERE id=$1 FOR UPDATE',[id]);
  requireThat(b.version===old.version,'최신 상품 정보를 불러와 주세요.',409,'VERSION_CONFLICT');
  const c=b.configuration ?? {};
  const allowedKinds=list(c.kinds,'kinds',(item,key)=>choice(item,key,kinds),3);
  const allowedChannels=list(c.channels,'channels',(item,key)=>choice(item,key,channels),4);
  if(!allowedKinds.length||!allowedChannels.length)invalid('channels');
  const map=(key,keys)=>Object.fromEntries(keys.map(name=>[name,price(c[key]?.[name],key+'.'+name)]));
  const config={name:text(c.name,'name',100),description:text(c.description,'description',800),kinds:allowedKinds,channels:allowedChannels,
    baseCount:integer(c.baseCount,'baseCount',1,500),extraCount:integer(c.extraCount,'extraCount',0,500),
    days:integer(c.days,'days',1,365),extraDays:integer(c.extraDays,'extraDays',0,365),
    features:list(c.features,'features',text),basePrice:price(c.basePrice,'basePrice'),reviewerPrice:price(c.reviewerPrice,'reviewerPrice'),
    extraDayPrice:price(c.extraDayPrice,'extraDayPrice'),channelPrices:map('channelPrices',allowedChannels),
    ...Object.fromEntries(Object.entries(options).map(([k,keys])=>[k,map(k,keys)]))};
  const result=await one(tx,`UPDATE service_products SET configuration=$2,active=$3,sort_order=$4,version=version+1
    WHERE id=$1 RETURNING *`,[id,config,yes(b.active,'active'),integer(b.sort_order,'sort_order',0,10000)]);
  await tx.query('INSERT INTO service_product_versions(product_id,version,snapshot,changed_by) VALUES($1,$2,$3,$4)',
    [id,result.version,result,actor.id]);
  return result;
}
export const times=(amount,units)=>units===0?0:amount==null?null:amount*units;
export async function estimate(tx,b) {
  const id=text(b.product,'product',80);
  const row=await one(tx,'SELECT * FROM service_products WHERE id=$1 AND active',[id]);
  const c=row.configuration;
  const input={product:id,kind:choice(b.kind,'kind',c.kinds),channels:list(b.channels,'channels',(item,key)=>choice(item,key,c.channels),4),
    count:integer(b.count,'count',1,Math.min(c.baseCount+c.extraCount,500)),days:integer(b.days,'days',1,c.days+c.extraDays),
    support:choice(b.support,'support',options.supportPrices),production:choice(b.production,'production',options.productionPrices),
    service:choice(b.service,'service',options.servicePrices)};
  if(!input.channels.length)invalid('channels','콘텐츠 채널을 선택해 주세요.');

  const lines=[
    {label:'기본 서비스',amount:c.basePrice},
    {label:'추가 모집 인원',amount:times(c.reviewerPrice,Math.max(0,input.count-c.baseCount))},
    {label:'채널 추가 비용',amount:input.channels.some(k=>c.channelPrices[k]==null)?null:input.channels.reduce((sum,k)=>sum+c.channelPrices[k],0)},
    {label:'운영 기간 연장',amount:times(c.extraDayPrice,Math.max(0,input.days-c.days))},
    {label:'운영 지원',amount:c.supportPrices[input.support]},
    {label:'콘텐츠 제작 조건',amount:c.productionPrices[input.production]},
    {label:'추가 서비스',amount:c.servicePrices[input.service]},
  ];
  return {input,version:row.version,productName:c.name,lines,example:true,
    total:lines.some(line=>line.amount==null)?null:lines.reduce((sum,line)=>sum+line.amount,0),
    notice:'제공 상품, 배송비, 추가 제작비 및 세금은 상담에서 확인해 주세요.'};
}
