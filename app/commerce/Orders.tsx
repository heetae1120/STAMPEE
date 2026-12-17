import {Period,options,search} from './Finance';
import {asKst} from '../phase02/model';
import {Area,Field,Select} from '../phase02/forms';
import {useEffect,useState} from 'react';
import {api,LocalError} from '../phase02/model';
import {ActionForm} from '../phase02/forms';
import {Check,date,View} from '../compliance/Common';
import {money} from '../business/model';
import {Link,navigate,useLocation} from '../router';
import {shop,desk,Breakdown,type Snapshot,type Buy} from './Catalog';

const url='/business/orders';
export const buy:Buy=(q,c)=>!c.eligible||c.mode==='OFF'||q.snapshot.total===null?
 <button className="btn" disabled>구매 조건 확인 필요</button>:
 document.querySelector('meta[name="stampy-journey"]')&&q.snapshot.total>0?
 <p role="status">이 실습은 무료 프로모션만 지원해요. 0원 쿠폰을 적용하고 다시 견적을 확인하세요.</p>:
 <ActionForm key={q.id} button="주문 만들기" run={async f=>{
   const order=await api<{id:string}>(shop+'orders',{quote:q.id,amount:q.snapshot.total,accept:f.has('accept')});
   navigate(url+'?id='+order.id);
 }}>
 <Check name="accept" required text="상품 내용, 금액, 서비스 약관 및 취소·환불 조건을 확인하고 동의합니다."/></ActionForm>;

type Checkout={customerKey:string|null;orderId:string;mode:string;amount:number;clientKey:string;successUrl:string;failUrl:string};
type SDK=(key:string)=>{payment:(opts:{customerKey:string})=>{requestPayment:(args:object)=>Promise<void>}};
declare global{interface Window{TossPayments?:SDK}}
async function start(path:string){
 const p=await api<Checkout>(path+'/checkout',{});
 if(p.mode==='MOCK')return api(shop+'confirm',p);
 if(!['TEST','PRODUCTION'].includes(p.mode)||!p.customerKey||!p.clientKey.startsWith(p.mode==='TEST'?'test_ck_':'live_ck_'))throw new LocalError(403,'결제가 비활성 상태입니다.',{});
 try{
  if(!window.TossPayments)await new Promise<void>((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='https://js.tosspayments.com/v2/standard';
   script.onload=()=>resolve();script.onerror=reject;document.head.append(script);
  });
  await window.TossPayments!(p.clientKey).payment({customerKey:p.customerKey}).requestPayment({
    method:'CARD',amount:{currency:'KRW',value:p.amount},orderName:p.mode==='TEST'?'STAMPY 모집 서비스 시험':'STAMPY 모집 서비스',orderId:p.orderId,
    successUrl:p.successUrl,failUrl:p.failUrl});
 }catch{throw new LocalError(409,'결제창이 닫혔거나 연결에 실패했습니다. 주문 상태를 확인하세요.',{})}
}
export default function Callback(){
 const [params]=useState(()=>new URLSearchParams(location.search));
 useEffect(()=>{history.replaceState(null,'',location.pathname)},[]);
 const ok=location.pathname==='/checkout/success'&&params.has('paymentKey');
 return <section className="policy-flow"><h1>{ok?'결제 승인 대기':'결제창 종료 또는 인증 실패'}</h1>
 {ok&&<ActionForm button="서버에서 결제 확인" run={async()=>{
   const r=await api<{id:string}>(shop+'confirm',{orderId:params.get('orderId'),paymentKey:params.get('paymentKey'),amount:Number(params.get('amount'))});
   navigate(url+'?id='+r.id);
 }}><p>서버의 승인 확인 후 주문에 반영합니다.</p></ActionForm>}
 <Link to={url}>주문 내역으로 돌아가기</Link></section>;
}
type Order={checkout_available:boolean;hints?:{state:string;attempts:number;created_at:string}[];refund:string;refunded:number;reserved:number;refunds:Refund[];alerts?:{kind:string}[];campaign_version:number;evidence:string;
 progress:{target:number;applicants:number;valid:number;selected:number;completed:number;shortage:number;ended:boolean};id:string;number:string;mode:string;total:number;state:string;created_at:string;expires_at:string;snapshot:Snapshot;
 payment?:string;approved_amount?:number;receipt?:string;entitlement?:string;campaign_state:string;events:{kind:string;created_at:string;amount:number}[]};
const labels:Record<string,string>={reviewing:'검토 중',requested:'요청 접수',advised:'안내 완료',succeeded:'환불 완료',rejected:'반려',refunding:'환불 승인',pending:'결제 대기',processing:'처리 중',paid:'결제 완료',cancelled:'취소',expired:'만료',promotion:'무료 프로모션',approved:'승인 확인',partial:'부분 환불',refunded:'전액 환불',
 created:'생성',confirming:'승인 중',unknown:'상태 확인 중',failed:'실패',assigned:'배정',consumed:'사용',revoked:'회수',review_required:'운영 검토',issued:'권리 발급',scheduled:'예약',open:'모집 중',closed:'마감'};
const label=(v?:string)=>v?labels[v]??v:'없음';
type Refund={id:string;state:string;amount:number;reason:string;decision:string;context:{stage:string;suggestion:keyof typeof options};created_at:string};
function Refunds({o,admin,refresh}:{o:Order;admin:boolean;refresh:()=>void}){
 const [key]=useState(()=>crypto.randomUUID());
 const path=(admin?desk:shop)+'orders/'+o.id;
 const n=(o.approved_amount??0)-o.refunded-o.reserved;
 const s=o.progress;
 return <section>
 <h2>환불과 증빙</h2>
 <p>환불 {money(o.refunded)} · 순결제 {money(n+o.reserved)} · 검토 중 {money(o.reserved)} · 잔여 {money(n)}</p>
 <p>목표 {s.target}명 · 신청 {s.applicants}명 · 유효 {s.valid}명 · 선정 {s.selected}명 · 체험 완료 {s.completed}명 · 부족 {s.shortage}명 · {s.ended?'마감':'마감 전'}</p>
 {o.alerts?.map(x=><p key={x.kind}>확인 필요 · {x.kind}</p>)}
 {o.refunds.map(x=><article key={x.id}>
  <h3>{label(x.state)} · {money(x.amount)}</h3><p>{date(x.created_at)} · {x.reason}</p><p>{x.decision}</p>
  {admin&&['requested','reviewing','unknown'].includes(x.state)&&<ActionForm secondary button="검토 결과 적용" onDone={refresh} run={f=>api(path+'/refunds/'+x.id,{...Object.fromEntries(f),amount:x.amount,campaign:o.campaign_state,protect:f.has('protect')})}>
    <p>요청 당시 {x.context.stage} · {options[x.context.suggestion]}</p>
    <Select label="조치" name="action" options={x.state==='unknown'?{retry:'기존 승인자가 조회 후 동일 요청 재처리'}:{review:'검토 시작',reject:'사유 작성 후 반려',approve:'시험 환불 승인'}}/>
    <Area name="reason" label="검토 사유 (구매자 공개)" required/>
    <Check name="protect" text="요청 금액, 진행 상태 및 기존 리뷰어 일정과 보상 보호 확인" required/></ActionForm>}
 </article>)}
 {!admin&&n>0&&!o.reserved&&<details><summary>환불 요청</summary>
 <ActionForm secondary button="환불 검토 요청" onDone={refresh} run={f=>api(path+'/refunds',{key,amount:Number(f.get('amount')),cause:f.get('cause'),reason:f.get('reason')})}>
  <Field name="amount" type="number" label="요청액 (원)" value={n} required/>
  <Select name="cause" label="유형" options={{other:'기타',brand:'브랜드 사정',reviewer:'리뷰어 사정',shortfall:'모집 미달',system:'시스템 오류'}}/>
  <Area name="reason" label="사유 (개인정보·계좌번호 입력 금지)" required/>
  <p>요청만으로 모집이 중단되거나 환불이 확정되지는 않습니다.</p></ActionForm></details>}
 {admin&&s.shortage>0&&<details><summary>미달 대응</summary>
  <ActionForm secondary button="대응 기록" onDone={refresh} run={f=>api(path+'/shortfall',{...Object.fromEntries(f),version:o.campaign_version,protect:f.has('protect'),end:f.get('end')?asKst(String(f.get('end'))):null})}>
  <Select name="action" label="조치" options={{coordinate:'일정 협의',extend:'기간 연장',reopen:'추가 모집',refund:'환불 검토',followup:'후속 캠페인 검토',stop:'신규 모집 중단'}}/>
  <Field name="end" label="새 마감일 (연장·추가 모집 시 한국 시간)" type="datetime-local"/>
  <Area name="reason" label="정책과 귀책 사유" required/><Check name="protect" required text="기존 참여자 보호 확인"/></ActionForm></details>}
 {!!o.approved_amount&&<p>세무 상담 {label(o.evidence)} · 중복 발급 여부 별도 검토</p>}
 {!!o.approved_amount&&(!admin&&!o.evidence||admin&&o.evidence&&o.evidence!=='advised')&&
 <ActionForm secondary button={admin?'상담 처리':'세무 증빙 상담 요청'} onDone={refresh} run={()=>api(path+'/evidence',{state:o.evidence==='reviewing'?'advised':'reviewing'})}>{null}</ActionForm>}
 </section>;
}
function Detail({o,admin,refresh}:{o:Order;admin:boolean;refresh:()=>void}){
 const path=(admin?desk:shop)+'orders/'+o.id;
 return <>
 <h2>{label(o.state)} · {o.mode}</h2><p>{o.number} · {date(o.created_at)}</p>
 <p>PG 처리 {label(o.payment)} · 권리 {label(o.entitlement)} · 캠페인 {label(o.campaign_state)}</p>
 <Breakdown s={o.snapshot}/>
 {!admin&&o.state==='pending'&&<>
  {!o.checkout_available?<button className="btn" disabled>결제 비활성</button>:
  <ActionForm run={()=>start(path)} onDone={refresh} button={o.mode==='MOCK'?'모의 결제 진행':o.mode==='PRODUCTION'?'결제창 열기':'테스트 결제창 열기'}>
    <p>{date(o.expires_at)}까지 · {money(o.total)}</p></ActionForm>}
  <ActionForm secondary run={()=>api(path+'/cancel',{})} onDone={refresh} button="미결제 주문 취소">{null}</ActionForm></>}
 {!admin&&o.entitlement==='assigned'&&o.campaign_state==='approved'&&<ActionForm button="모집 공개 또는 예약" run={async()=>{
   const result=await api<{blocked?:boolean}>(path+'/publish',{});
   if(result.blocked)throw new LocalError(409,'공개 조건이 바뀌어 운영자 검토를 요청했습니다.',{});
 }} onDone={refresh}><p>시작일이 미래이면 예약됩니다.</p></ActionForm>}
 {o.checkout_available&&(o.state==='processing'||admin&&!!o.approved_amount||!admin&&o.refund==='unknown')&&<ActionForm secondary button="PG 상태 재조회" run={()=>api(path+'/recover',{})} onDone={refresh}>
  <p>중복 결제 없이 거래를 다시 조회합니다.</p></ActionForm>}
 {o.receipt?<a href={o.receipt} rel="noreferrer" target="_blank">{o.mode==='PRODUCTION'?'영수증 보기':'시험 영수증 보기'}</a>:<p>발급된 PG 영수증 없음</p>}
 {admin&&o.hints&&o.hints.length>0&&<details><summary>PG 알림 처리 기록</summary>{o.hints.map((x,i)=><p key={i}>{date(x.created_at)} · {x.state} · {x.attempts}회</p>)}</details>}
 <Refunds o={o} admin={admin} refresh={refresh}/>
 <details><summary>거래 이력</summary>{o.events.map((e,i)=><p key={i}>{date(e.created_at)} · {label(e.kind)} {e.amount?money(e.amount):''}</p>)}</details></>;
}
export function Orders({admin=false}:{admin?:boolean}){
 const {query}=useLocation(),id=query.get('id'),base=admin?'/admin/orders':url;
 const path=(admin?desk:shop)+'orders';
 const [filter,set]=useState('');
 return <><h1>주문·결제</h1><p>MOCK·TEST 주문은 실제 금전 거래와 세무 증빙 효력이 없습니다.</p>
 {id?<><Link to={base}>전체 주문</Link><View<Order> path={path+'/'+encodeURIComponent(id)}>{(o,refresh)=><Detail o={o} admin={admin} refresh={refresh}/>}</View></>:
 <><details><summary>주문 필터</summary><ActionForm secondary button="필터 적용" run={async f=>set(search(f))}>
 <div className="p2-grid"><Period value="all"/><Field name="campaign" label="캠페인명"/><Field name="product" label="상품 코드"/>
 <Select name="payment" label="결제" options={{'':'전체',pending:'미결제',processing:'처리 중',unknown:'확인 필요',failed:'실패',paid:'승인',partial:'부분 환불',refunded:'전액 환불',expired:'만료',promotion:'무료'}}/>
 <Select name="refund" label="환불" options={{'':'전체',requested:'요청',reviewing:'검토',processing:'처리',unknown:'확인 필요',succeeded:'완료',rejected:'반려'}}/></div>
 </ActionForm></details><View<Order[]> path={path+'?'+filter}>{rows=>rows.length?rows.map(o=><article key={o.id}>
 <h3><Link to={base+'?id='+o.id}>{o.snapshot.campaign?.title} · {label(o.state)}</Link></h3>
 <p>{o.number} · {date(o.created_at)}</p>
 <p>{o.snapshot.product.spec.name} · {money(o.total)} · PG {label(o.payment)} · {o.mode}</p>
 <p>환불 {label(o.refund)} · {money(o.refunded)} · 순결제 {money((o.approved_amount??0)-o.refunded)}</p></article>):<p>아직 주문이 없습니다.</p>}</View></>}</>;
}
