import { useState } from 'react';
import { api, channels, kinds } from '../phase02/model';
import { ActionForm, Area, Field, Select } from '../phase02/forms';
import { DataState, money, useBusinessData, type Estimate, type Product } from './model';
import { Status } from '../components/system';

const options={support:{standard:'기본 지원',managed:'운영 대행'},
 production:{standard:'기본 조건',extended:'추가 촬영·제작'},service:{none:'선택 안 함',brief:'미션 기획 지원'}};
function QuoteForm({product,onResult}:{product:Product;onResult:(result:Estimate|null)=>void}){
 const c=product.configuration;
 return <ActionForm button="예상 비용 계산" run={async f=>onResult(await api<Estimate>('/services/estimate',{
   product:product.id,kind:f.get('kind'),channels:f.getAll('channels'),count:Number(f.get('count')),days:Number(f.get('days')),
   support:f.get('support'),production:f.get('production'),service:f.get('service'),
 }))}>
   <div className="biz-fields" onChange={()=>onResult(null)}>
     <Select label="체험 방식" name="kind" options={Object.fromEntries(c.kinds.map(k=>[k,kinds[k]]))}/>
     <fieldset><legend>콘텐츠 채널</legend><div className="biz-checks">{c.channels.map((ch,i)=>
       <label key={ch}><input type="checkbox" name="channels" value={ch} defaultChecked={i===0}/> {channels[ch]}</label>)}</div></fieldset>
     <Field label={'모집 인원 · 최대 '+Math.min(c.baseCount+c.extraCount,500)+'명'} name="count" type="number" value={c.baseCount} required/>
     <Field label={'운영 기간 · 최대 '+(c.days+c.extraDays)+'일'} name="days" type="number" value={c.days} required/>
     <Select label="운영 지원" name="support" options={options.support}/>
     <Select label="콘텐츠 제작 조건" name="production" options={options.production}/>
     <Select label="추가 서비스" name="service" options={options.service}/>
   </div>
 </ActionForm>;
}
export function InquiryFields({publicForm=false}:{publicForm?:boolean}){
 return <>{publicForm&&<div className="biz-fields"><Field label="이름 또는 업체명" name="name" required/>
   <Field label="회신 이메일" name="email" type="email" required/></div>}
   <Field label="문의 제목" name="subject" required/><Area label="문의 내용" name="message" required/>
 </>;
}
export default function Services({publicPage=false}:{publicPage?:boolean}){
 const products=useBusinessData<Product[]>('/services/products');
 const [productId,setProduct]=useState('');
 const [estimate,setEstimate]=useState<Estimate|null>(null);
 const [received,setReceived]=useState(false);
 return <div className="biz-tools"><DataState state={products}>{rows=>{
   const product=rows.find(p=>p.id===productId)??rows[0];
   if(!product)return <p className="biz-empty">현재 공개된 상품이 없어요. 상담에서 운영 범위를 확인할 수 있어요.</p>;
   return <div className="biz-service-grid">
     <div><label>서비스 상품<select value={product.id} onChange={e=>{setProduct(e.target.value);setEstimate(null);}}>
       {rows.map(p=><option key={p.id} value={p.id}>{p.configuration.name}</option>)}</select></label>
       <p>{product.configuration.description}</p>
       <ul>{product.configuration.features.map(feature=><li key={feature}>{feature}</li>)}</ul>
       <QuoteForm key={product.id} product={product} onResult={setEstimate}/>
     </div>
     <div className="biz-panel biz-estimate" aria-live="polite"><h3>예상 비용</h3>
       {estimate?<><p><Status tone={estimate.total===null?'warn':'info'}>{estimate.total===null?'상담 필요':'참고 견적'}</Status> 참고용이며 계약 금액이 아니에요.</p><dl className="biz-values">
         {estimate.lines.map(line=><div key={line.label}><dt>{line.label}</dt><dd>{money(line.amount)}</dd></div>)}
         <div className="biz-total"><dt>예상 총비용</dt><dd><strong>{money(estimate.total)}</strong></dd></div>
       </dl><p className="biz-note">{estimate.notice}</p></>:<p className="biz-note">왼쪽에서 조건을 고르고 "예상 비용 계산"을 누르면 항목별 금액이 여기에 보여요. 조건을 바꾸면 결과를 지우고 다시 계산해요.</p>}
     </div>
   </div>;
 }}</DataState>
 <section id="business-contact" className="biz-panel"><h3>상품·제휴 상담</h3>
   {received?<p role="status" className="notice ok">상담이 접수됐어요. 회신은 등록한 연락처로 보내 드려요.</p>:<ActionForm secondary={!publicPage} button={estimate?'예상 비용과 함께 문의':'상담 문의 접수'} run={async f=>{
     await api(publicPage?'/services/inquiries':'/business/inquiries',{...Object.fromEntries(f),kind:'service',estimate:estimate?.input,estimateVersion:estimate?.version});
     setReceived(true);
   }}><InquiryFields publicForm={publicPage}/></ActionForm>}
 </section></div>;
}
