import {managed} from '../auth/managed';
import {RefundPolicy} from './Finance';
import {useRef,useState,type ReactNode} from 'react';
import {api,channels,kinds,type ChannelKey,type Kind,localTime,asKst} from '../phase02/model';
import {ActionForm,Field,Area,Select} from '../phase02/forms';
import {View,Check,date} from '../compliance/Common';
import {money} from '../business/model';
import {Link,useLocation} from '../router';
export const shop='/business/commerce/',desk='/admin/console/commerce/';
type Window={start?:string;end?:string;active:boolean};
type Option=Window&{id:string;name:string;max:number;unit:string;condition:string;amount:number};
type Product=Window&{type:string;name:string;features:string;description:string;terms:string;visible:boolean;sort:number;basePrice:number|null;baseCount:number;maxCount:number;
 days:number;maxDays:number;channels:ChannelKey[];kinds:Kind[];options:Option[];reviewerPrice:number;extraDayPrice:number;channelPrice:number;tax:string;rounding:string;vatBps:number;approved:boolean};
type Coupon=Window&{method:string;value:number;minimum:number;maxDiscount:number;limit:number;perOrg:number;org:string;brand:string;product:string;first:boolean;free:boolean};
type Offer<T>={version:number;code:string;spec:T};
export type Snapshot={input:{count:number;days:number;kind:Kind;channels:ChannelKey[]};lines:{label:string;amount:number|null;quantity?:number}[];subtotal:number;supply:number;vat:number;discount:number;total:number|null;
 product:Offer<Product>;campaign?:{id:string;title:string};policies:{title:string;version:string;body:string}[];refund:Offer<{terms:string}>|null};
type Quote={id:string;expires_at:string;snapshot:Snapshot};
type Catalog={mode:string;eligible:boolean;products:Offer<Product>[];campaigns:{id:string;title:string}[]};
const readWindow=(f:FormData,p='')=>({active:f.has(p+'active'),...Object.fromEntries(['start','end'].map(k=>[k,f.get(p+k)?asKst(String(f.get(p+k))):null]))});
function Dates({w,p=''}:{w?:Window;p?:string}){
 return <><Check name={p+'active'} text="활성" checked={w?.active}/>
 {['start','end'].map((k,i)=><Field key={k} name={p+k} type="datetime-local" label={(i?'종료':'시작')+' (선택 · 한국 시간)'} value={w?.[k as 'start'|'end']?localTime(w[k as 'start'|'end']!):''}/>)}</>;
}
function flags(f:FormData,keys:string[]){return Object.fromEntries(keys.map(k=>[k,f.has(k)]))}
const units={planning:'기획 지원',operation:'운영 지원',report:'추가 보고서',content:'제작 지원'};
function Editor({item,coupon,refresh}:{item?:Offer<Product&Coupon>;coupon:boolean;refresh:()=>void}){
 const v=item?.spec;
 const numbers:Record<string,[string,number]>=coupon?{value:['할인값',10],minimum:['최소 금액',0],maxDiscount:['할인 상한',10000],limit:['전체 한도',10],perOrg:['조직 한도',1]}:
 {baseCount:['기본 정원',5],maxCount:['최대 정원',5],days:['기본 일수',7],maxDays:['최대 일수',7],reviewerPrice:['추가 1인',0],extraDayPrice:['추가 1일',0],channelPrice:['추가 채널당',0],vatBps:['세율 (100당 1%)',1000],sort:['정렬 순서',10]};
 return <ActionForm secondary button="새 버전 저장" onDone={refresh} run={f=>{
   const options=Object.keys(units).filter(id=>f.get(id+'name')).map(id=>({id,...readWindow(f,id),name:f.get(id+'name'),unit:f.get(id+'unit'),max:Number(f.get(id+'max')),amount:Number(f.get(id+'amount')),condition:f.get(id+'condition')}));
   const spec={...Object.fromEntries(f),...readWindow(f),...flags(f,['visible','approved','first','free']),
    ...Object.fromEntries(Object.keys(numbers).map(k=>[k,Number(f.get(k))])),basePrice:f.get('basePrice')?Number(f.get('basePrice')):null,
    kinds:f.getAll('kinds'),channels:f.getAll('channels'),options};
   return api(desk+'catalog',{family:coupon?'coupon':'product',code:item?.code??f.get('code'),version:item?.version??0,spec});
 }}>
  <div className="p2-grid">
  {!item&&<Field name="code" label="고유 코드" required/>}
  {coupon?<><Select label="할인 방식" name="method" value={v?.method} options={{percent:'정률 (%)',fixed:'정액 (원)'}}/>
    <Field name="org" label="지정 조직 ID (선택)" value={v?.org}/><Field name="brand" label="지정 브랜드 ID (선택)" value={v?.brand}/><Field name="product" label="지정 상품 코드 (선택)" value={v?.product}/>
    <Check name="first" text="첫 구매 전용" checked={v?.first}/><Check name="free" text="0원 프로모션 승인" checked={v?.free}/></>:<>
    <Field name="name" label="상품명" required value={v?.name}/><Field name="type" label="유형 코드" required value={v?.type}/>
    <Field name="basePrice" label="기본가 (비우면 상담)" type="number" value={v?.basePrice??''}/>
    <Select label="가격 기준" name="tax" options={{extra:'세금 별도',included:'세금 포함'}} value={v?.tax}/>
    <Select label="원 미만" name="rounding" options={{floor:'버림','half-up':'반올림'}} value={v?.rounding}/>
    <Area name="description" label="설명" value={v?.description} required/><Area name="features" label="기본 기능" value={v?.features} required/>
    <Area name="terms" label="이용 조건" value={v?.terms} required/>
    <Check name="visible" text="목록 공개" checked={v?.visible}/><Check name="approved" text="가격과 세금 기준 승인" checked={v?.approved}/>
    {Object.entries({channels,kinds}).map(([name,items])=><fieldset key={name}><legend>{name==='channels'?'채널':'체험'}</legend>
      {Object.entries(items).map(([k,label])=><label className="policy-check" key={k}><input type="checkbox" name={name} value={k} defaultChecked={!v||(v[name as 'channels'|'kinds'] as string[]).includes(k)}/>{label}</label>)}</fieldset>)}
  </>}
  {Object.entries(numbers).map(([k,[label,n]])=><Field key={k} label={label} name={k} type="number" value={Number(v?.[k as keyof Product&keyof Coupon]??n)} required/>)}
  <Dates w={v}/></div>
  {!coupon&&Object.entries(units).map(([id,text])=>{
   const o=v?.options.find(x=>x.id===id);
   return <details key={id}><summary>{text} 옵션</summary><div className="p2-grid">
    <Field label="옵션명 (비우면 제외)" name={id+'name'} value={o?.name}/><Field label="단가" type="number" name={id+'amount'} value={o?.amount??0}/>
    <Select name={id+'unit'} label="기준" options={{once:'한 번',quantity:'수량별'}} value={o?.unit}/>
    <Field label="수량 상한" name={id+'max'} type="number" value={o?.max??1}/><Field label="제공 조건" name={id+'condition'} value={o?.condition}/>
    <Dates p={id} w={o}/></div></details>;
  })}
 </ActionForm>;
}
export const mockCardPreview=()=>!!document.querySelector('meta[name="stampy-journey"][data-mock-card="true"]');
export function CatalogAdmin(){
 return <View<{versions:(Offer<Product&Coupon>&{family:string;created_at:string})[];claims:{code:string;state:string;organization_id:string}[]}> path={desk+'catalog'}>{({versions,claims},refresh)=><>
  <h1>모집 상품과 쿠폰</h1>
  {mockCardPreview()&&<p>모의 카드 실습 · 시험 상품을 등록하면 브랜드가 쿠폰 없이 모집 1건을 결제해 볼 수 있어요. 카드 입력과 실제 청구는 없어요.</p>}
  {document.querySelector('meta[name="stampy-journey"]')&&<p>{mockCardPreview()?'0원 주문도 시험하려면':'실습 순서'} · 시험 상품 등록 후 할인 쿠폰의 신규 등록을 여세요. STARTER 전용 정률 100%, 상한 49,000원, 전체·조직 각 1회로 설정하고 활성과 0원 프로모션 승인을 확인하세요. 첫 구매 전용은 이미 주문한 조직이 사용할 수 없어요.</p>}<p>기존 주문 조건은 유지됩니다. 판매를 중지하려면 활성을 해제해 저장하세요.</p>
  {!managed&&!versions.some(x=>x.family==='product')&&<ActionForm button="시험 상품 3개 등록" onDone={refresh} run={()=>api(desk+'samples',{})}>{null}</ActionForm>}
  {['product','coupon'].map(family=><section key={family}><h2>{family==='product'?'모집 상품':'할인 쿠폰'}</h2>
   <details><summary>신규 등록</summary><Editor coupon={family==='coupon'} refresh={refresh}/></details>
   {versions.filter(x=>x.family===family).map((x,i,all)=><details key={x.code+x.version}>
     <summary>{x.code} · v{x.version} · {x.spec.active?'활성':'중지'} · {date(x.created_at)}</summary>
     {all.find(y=>y.code===x.code)===x?<Editor item={x} coupon={family==='coupon'} refresh={refresh}/>:<p>{JSON.stringify(x.spec)}</p>}
   </details>)}
  </section>)}
  <RefundPolicy version={Math.max(0,...versions.filter(x=>x.family==='refund').map(x=>x.version))} refresh={refresh}/>
  {versions.filter(x=>x.family==='refund').map(x=><details key={x.version}><summary>환불 v{x.version}</summary><p>{JSON.stringify(x.spec)}</p></details>)}
  <details><summary>쿠폰 예약과 사용</summary>{claims.map((x,i)=><p key={i}>{x.code} · {x.organization_id} · {x.state}</p>)}</details>
 </>}</View>;
}
export function Breakdown({s}:{s:Snapshot}){
 return <section><h2>{s.campaign?.title??'모집 예상 비용'}</h2><p>{s.product.spec.name} · v{s.product.version} · {s.input.count}명 · {s.input.days}일 · {s.input.channels.map(k=>channels[k]).join(', ')}</p>
 <ul className="ui-rows">{s.lines.map((line,i)=><li key={i}>{line.label} {line.quantity&&'× '+line.quantity}<strong>{money(line.amount)}</strong></li>)}</ul>
 {s.total!==null&&<p>할인 {money(s.discount)} · 공급가액 {money(s.supply)} · 부가세 {money(s.vat)}</p>}
 <h3>합계 {money(s.total)}</h3><p>{s.product.spec.terms}</p>
 <p>{s.refund?.spec.terms??'환불 기준 미확정 · 운영자 검토'}</p>
 {s.policies.map(p=><details key={p.title}><summary>{p.title} · {p.version}</summary><p>{p.body}</p></details>)}
 </section>;
}
export type Buy=(q:Quote,c:Catalog)=>ReactNode;
function Pick({data,buy}:{data:Catalog;buy?:Buy}){
 const {query}=useLocation();
 const [id,set]=useState(query.get('product')??data.products[0]?.code);
 const [campaign,select]=useState(query.get('campaign')??'');
 const [q,show]=useState<Quote>();
 const revision=useRef(0);
 function discard(){revision.current++;show(undefined)}
 const selected=data.products.find(x=>x.code===id)??data.products[0],v=selected?.spec;
 if(!v)return <p>현재 판매 중인 상품이 없습니다.</p>;
 return <>
 <p>승인된 모집 공고 1건씩 주문합니다. 모집 인원은 정원이며 실제 신청자 수를 보장하지 않아요. 결제 후 주문 내역에서 공고 공개 또는 예약을 선택하세요.</p>
 <section><h2>상품 선택</h2>{data.products.map(p=><article key={p.code}>
  <h3>{p.spec.name} · {money(p.spec.approved?p.spec.basePrice:null)} ({p.spec.tax==='extra'?'세금 별도':'세금 포함'})</h3>
  <p>{p.spec.description} · {p.spec.features}</p>
  <p>기본 {p.spec.baseCount}명 / 최대 {p.spec.maxCount}명 · {p.spec.days}일 / 최대 {p.spec.maxDays}일</p>
  <button className="btn" aria-pressed={selected.code===p.code} onClick={()=>{set(p.code);discard()}}>{selected.code===p.code?'선택됨':p.spec.name+' 선택'}</button>
 </article>)}</section>
 <section onChange={discard}><h2>견적 조건</h2>
 <Select name="campaign" label="승인된 캠페인" options={{'':'초안 작성 전 예상 견적',...Object.fromEntries(data.campaigns.map(c=>[c.id,c.title]))}} value={campaign} onChange={select}/>
 <ActionForm key={selected.code+campaign} button={campaign?'확정 견적 확인':'예상 비용 계산'} secondary={!!q} run={async f=>{
  const options=v.options.filter(x=>Number(f.get('opt-'+x.id))>0).map(x=>({id:x.id,quantity:Number(f.get('opt-'+x.id))}));
  const request=++revision.current;
  const quote=await api<Quote>(shop+'quote',{product:selected.code,campaign,count:Number(f.get('count')),days:Number(f.get('days')),kind:f.get('kind'),channels:f.getAll('channels'),coupon:f.get('coupon'),options});
  if(request===revision.current)show(quote);
 }}>
  {campaign?<p>승인된 정원, 기간과 채널을 자동으로 적용합니다.</p>:<div className="p2-grid">
   <Select label="방식" name="kind" options={Object.fromEntries(v.kinds.map(k=>[k,kinds[k]]))}/>
   <Field name="count" type="number" label="정원" value={v.baseCount} required/><Field name="days" type="number" label="모집 일수" value={v.days} required/>
   <fieldset><legend>채널</legend>{v.channels.map((k,i)=><label className="policy-check" key={k}><input name="channels" type="checkbox" value={k} defaultChecked={!i}/>{channels[k]}</label>)}</fieldset>
  </div>}
  {v.options.filter(x=>x.active).map(x=><Field key={x.id} name={'opt-'+x.id} type="number" value={0} label={x.name+' · '+money(x.amount)+' · 최대 '+x.max+'개 '+x.condition}/>)}
  <Field name="coupon" label="쿠폰 코드 (선택)"/>
 </ActionForm></section>
 {q&&<><Breakdown s={q.snapshot}/><p>{date(q.expires_at)}까지 유효</p>
  {q.snapshot.campaign?buy?.(q,data):<Link to={'/business/campaigns/new?'+new URLSearchParams({product:selected.code,kind:q.snapshot.input.kind,quota:String(q.snapshot.input.count),channels:q.snapshot.input.channels.join(',')})}>이 조건으로 초안 작성</Link>}</>}
 </>;
}
export function Store({buy}:{buy?:Buy}){
 return <View<Catalog> path={shop+'catalog'}>{data=><><h1>모집 서비스 구매</h1>
 <p>{data.mode==='OFF'?'결제 연동 전 · 결제 불가':data.mode==='PRODUCTION'?'운영 결제':'시험 전용 · 실제 금전 거래가 발생하지 않습니다.'}</p>
 {mockCardPreview()&&data.mode==='MOCK'&&<p>쿠폰 코드를 비워 두면 모의 카드로 결제해 볼 수 있어요. 실제 카드 정보를 입력할 필요가 없어요.</p>}
 {!data.eligible&&<Link to="/business/verification">인증된 조직 소유자만 주문할 수 있습니다. 인증 확인하기</Link>}
 <Pick data={data} buy={buy}/></>}</View>;
}
