import { StorePreview } from '../components/map/StoreLocation';
import { ActionForm, Area, Field, Select } from '../phase02/forms';
import { api, channels, displayTime, kinds, lines } from '../phase02/model';
import { Link } from '../router';
import { DataState, inquiryKinds, inquiryStates, money, useBusinessData, type DirectoryRecord, type Inquiry, type Product } from './model';

function ProductEdit({product:p,refresh}:{product:Product;refresh:()=>void}){
 const c=p.configuration;
 const options={
   supportPrices:{standard:'기본 지원',managed:'운영 대행'},
   productionPrices:{standard:'기본 제작',extended:'추가 제작'},
   servicePrices:{none:'추가 서비스 없음',brief:'미션 기획'},
   channelPrices:channels,
 };
 return <ActionForm key={p.version} button="상품 구성 저장" onDone={refresh} run={f=>{
   const str=(key:string)=>String(f.get(key)??'');
   const price=(key:string)=>str(key)===''?null:Number(str(key));
   return api('/admin/service-products/'+p.id,{
     version:p.version, active:f.has('active'),sort_order:Number(f.get('sort_order')),
     configuration:{name:str('name'),description:str('description'),features:lines(f.get('features')),
       kinds:f.getAll('kinds'),channels:f.getAll('channels'),
       ...Object.fromEntries(['baseCount','extraCount','days','extraDays'].map(key=>[key,Number(f.get(key))])),
       ...Object.fromEntries(['basePrice','reviewerPrice','extraDayPrice'].map(key=>[key,price(key)])),
       ...Object.fromEntries(Object.entries(options).map(([key,labels])=>[key,Object.fromEntries(Object.keys(labels).map(x=>[x,price(key+'.'+x)]))])),
     },
   },'PATCH');
 }}>
   <p>비용을 비우면 상담 필요로 표시됩니다. 입력한 가격은 참고 견적로 안내합니다.</p>
   <div className="p2-grid">
    <Field label="상품명" name="name" value={c.name} required/><Field label="노출 순서" name="sort_order" type="number" value={p.sort_order} required/>
    <Area label="상품 설명" name="description" value={c.description} required/><Area label="제공 기능 · 줄마다 하나" name="features" value={c.features}/>
    <Field label="기본 모집 인원" name="baseCount" value={c.baseCount} type="number" required/>
    <Field label="추가 인원 한도" name="extraCount" value={c.extraCount} type="number" required/>
    <Field label="기본 운영 일수" name="days" value={c.days} type="number" required/>
    <Field label="추가 운영 일수 한도" name="extraDays" value={c.extraDays} type="number" required/>
    <Field label="기본 비용" name="basePrice" value={c.basePrice??undefined} type="number"/>
    <Field label="추가 1명 비용" name="reviewerPrice" value={c.reviewerPrice??undefined} type="number"/>
    <Field label="추가 1일 비용" name="extraDayPrice" value={c.extraDayPrice??undefined} type="number"/>
    {Object.entries(options).flatMap(([key,labels])=>Object.entries(labels).map(([k,name])=><Field key={key+k} label={name+' 비용'}
      name={key+'.'+k} value={c[key as keyof typeof options][k]??undefined} type="number"/>))}
   </div>
   <fieldset><legend>체험 방식</legend>{Object.entries(kinds).map(([key,name])=>
     <label key={key}><input type="checkbox" name="kinds" value={key} defaultChecked={c.kinds.includes(key as keyof typeof kinds)}/> {name}</label>)}</fieldset>
   <fieldset><legend>콘텐츠 채널</legend>{Object.entries(channels).map(([key,name])=>
     <label key={key}><input type="checkbox" name="channels" value={key} defaultChecked={c.channels.includes(key as keyof typeof channels)}/> {name}</label>)}</fieldset>
   <label><input type="checkbox" name="active" defaultChecked={p.active}/> 공개 상품</label>
 </ActionForm>;
}
function ProductHistory({id,revision}:{id:string;revision:number}){
 const data=useBusinessData<{version:number;changed_at:string;snapshot:Product}[]>('/admin/service-products/'+id+'/versions',revision);
 return <DataState state={data}>{rows=><ul>{rows.map(r=><li key={r.version}>버전 {r.version} · {displayTime(r.changed_at)} · 기본 비용 {money(r.snapshot.configuration.basePrice)}</li>)}</ul>}</DataState>;
}
export default function AdminBusiness({revision,refresh}:{revision:number;refresh:()=>void}){
 const directory=useBusinessData<{organizations:{id:string;name:string}[];brands:DirectoryRecord[];venues:DirectoryRecord[]}>('/admin/business-directory',revision);
 const products=useBusinessData<Product[]>('/admin/service-products',revision);
 const inquiries=useBusinessData<Inquiry[]>('/admin/business-inquiries',revision);
 return <section>
   <h2>사업자 운영</h2>
   <details className="card p2-panel"><summary>사업자·브랜드 및 매장 검증</summary>
     <DataState state={directory} retry={refresh}>{data=><>
       {data.organizations.map(o=><div key={o.id}><h3>{o.name}</h3><p>{data.brands.filter(b=>b.organization_id===o.id).map(b=>b.profile.name).join(', ')||'등록 브랜드 없음'}</p>
         {data.venues.filter(v=>v.organization_id===o.id).map(v=><details className="card p2-panel" key={v.id}><summary>{v.profile.name} · {v.verified?'검증 완료':'검증 대기'}</summary>
           <p>{v.profile.address} · {v.profile.latitude}, {v.profile.longitude}</p>
           <StorePreview latitude={Number(v.profile.latitude)} longitude={Number(v.profile.longitude)}/>
           {v.profile.naverUrl&&<a href={String(v.profile.naverUrl)} target="_blank" rel="noopener noreferrer">네이버 플레이스 확인</a>}
           <ActionForm key={v.version} button="검증 결과 저장" onDone={refresh} run={f=>api('/admin/business-venues/'+v.id+'/verification',{
             version:v.version,verified:f.has('verified'),map_approved:f.has('map_approved'),reason:f.get('reason'),
           })}><label><input type="checkbox" name="verified" defaultChecked={v.verified}/> 매장 검증 완료</label>
             <label><input type="checkbox" name="map_approved" defaultChecked={v.map_approved}/> 지도 공개 승인</label>
             <Field label="검증 사유" name="reason" required/>
           </ActionForm>
         </details>)}
       </div>)}
     </>}</DataState>
   </details>
   <details className="card p2-panel"><summary>서비스 상품과 가격 정책</summary>
     <DataState state={products} retry={refresh}>{rows=>rows.map(p=><details className="card p2-panel" key={p.id}>
       <summary>{p.configuration.name} · 버전 {p.version}</summary>
       <ProductEdit product={p} refresh={refresh}/><h4>변경 이력</h4><ProductHistory id={p.id} revision={revision}/>
     </details>)}</DataState>
   </details>
   <details className="card p2-panel"><summary>사업자 문의·운영 이슈</summary>
     <DataState state={inquiries} retry={refresh}>{rows=>rows.length?rows.map(i=><details className="card p2-panel" key={i.id}>
       <summary>{i.subject} · {inquiryKinds[i.kind as keyof typeof inquiryKinds]} · {inquiryStates[i.state as keyof typeof inquiryStates]}</summary>
       <p>{i.organization_name??i.contact?.name??'공개 문의'} {i.contact?.email&&'· '+i.contact.email}</p><p>{i.message}</p>
       {i.campaign_id&&<Link to={'/admin?campaign='+i.campaign_id}>{i.campaign_title??'연결된 캠페인'}</Link>}
       {i.estimate&&<p>{i.estimate.productName} · {money(i.estimate.total)} · 계산 버전 {i.estimate.version}</p>}
       {i.replies.map((r,index)=><blockquote key={index}>{r.message} · {displayTime(r.created_at)}</blockquote>)}
       <ActionForm key={i.state} button="문의 상태 저장" onDone={refresh} run={f=>api('/admin/business-inquiries/'+i.id+'/reply',Object.fromEntries(f))}>
        <Select label="문의 상태" name="state" options={inquiryStates} value={i.state}/><Area label="내부 답변" name="message"/>
       </ActionForm>
     </details>):<p>접수된 문의가 없어요.</p>}</DataState>
   </details>
 </section>;
}
