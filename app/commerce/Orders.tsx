import {Period,options,search} from './Finance';
import {asKst} from '../phase02/model';
import {Area,Field,Select} from '../phase02/forms';
import {useEffect,useRef,useState} from 'react';
import {forget,preparePayment,remember,takeReturn,type Checkout} from './checkout';
import {api,LocalError} from '../phase02/model';
import {ActionForm} from '../phase02/forms';
import {Check,date,View} from '../compliance/Common';
import {money} from '../business/model';
import {Link,navigate,useLocation} from '../router';
import {shop,desk,Breakdown,mockCardPreview,type Snapshot,type Buy} from './Catalog';

const url='/business/orders';
export const buy:Buy=(q,c)=>!c.eligible||c.mode==='OFF'||q.snapshot.total===null?
 <button className="btn" disabled>구매 조건 확인 필요</button>:
 document.querySelector('meta[name="stampy-journey"],meta[name="stampy-private-beta"]')&&q.snapshot.total>0&&!(c.mode==='MOCK'&&mockCardPreview())?
 <p role="status">현재 무료 프로모션만 지원해요. 0원 쿠폰을 적용하고 다시 견적을 확인하세요.</p>:
 <ActionForm key={q.id} button="주문 만들기" run={async f=>{
   const order=await api<{id:string}>(shop+'orders',{quote:q.id,amount:q.snapshot.total,accept:f.has('accept')});
   navigate(url+'?id='+order.id);
 }}>
 <Check name="accept" required text="상품 내용, 금액, 서비스 약관 및 취소·환불 조건을 확인하고 동의합니다."/></ActionForm>;

type SDK=(key:string)=>{payment:(opts:{customerKey:string})=>{requestPayment:(args:object)=>Promise<void>}};
declare global{interface Window{TossPayments?:SDK}}
let loading:Promise<SDK>|undefined;
function loadSDK(){
 if(window.TossPayments)return Promise.resolve(window.TossPayments);
 if(!loading)loading=new Promise<SDK>((resolve,reject)=>{
   const script=document.createElement('script');
   const failed=()=>{clearTimeout(timer);script.remove();loading=undefined;reject(new Error('SDK unavailable'))};
   const timer=setTimeout(failed,15000);
   script.src='https://js.tosspayments.com/v2/standard';
   script.referrerPolicy='no-referrer';
   script.onload=()=>{if(!window.TossPayments)return failed();clearTimeout(timer);resolve(window.TossPayments)};
   script.onerror=failed;
   document.head.append(script);
 });
 return loading;
}
async function start(path:string,o:Order){
 const p=await api<Checkout>(path+'/checkout',{});
 if(p.mode==='MOCK'&&o.mode==='MOCK')return api(shop+'confirm',p);
 const payment=preparePayment(o,p,location.origin);
 if(!payment||!p.customerKey)throw new LocalError(409,'주문 정보가 달라졌어요. 주문 내역을 새로고침해 확인하세요.',{});
 const sdk=await loadSDK().catch(()=>{throw new LocalError(503,'결제창을 열지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.',{})});
 try{remember(sessionStorage,payment.ref)}
 catch{throw new LocalError(409,'이 브라우저에서 결제 정보를 확인할 수 없어요. 사이트 데이터 저장을 허용한 뒤 다시 시도해 주세요.',{})}
 try{
   await sdk(p.clientKey).payment({customerKey:p.customerKey}).requestPayment(payment.request);
 }catch{
   try{forget(sessionStorage,payment.ref)}catch{/* The user may have blocked storage. */}
   throw new LocalError(409,'결제창이 닫혔거나 연결이 끊겼어요. 다시 결제하기 전에 주문 내역을 확인하세요.',{});
 }
}

export default function Callback(){
 const [result,set]=useState<ReturnType<typeof takeReturn>>();
 const [failed,fail]=useState<'order'|'approval'|null>(null),[busy,working]=useState(false);
 const received=useRef(false),submitted=useRef(false);
 async function confirm(data:NonNullable<ReturnType<typeof takeReturn>>){
   if(!data.confirmation||submitted.current)return;
   submitted.current=true;
   working(true);
   try{
     const response=await api<{id:string}>(shop+'confirm',data.confirmation,'POST',AbortSignal.timeout(20000));
     if(response.id!==data.ref.id)throw Error('Unexpected order');
     if(location.pathname==='/checkout/success')navigate(url+'?id='+data.ref.id,{replace:true});
   }catch{fail('approval')}
 }
 useEffect(()=>{
   // Strict Mode may replay this effect. Consume a single callback per tab only once.
   if(received.current)return;
   received.current=true;
   const query=new URLSearchParams(location.search);
   navigate(location.pathname,{replace:true,keepScroll:true});
   try{
     const data=takeReturn(sessionStorage,location.pathname,query);
     if(!data?.confirmation){set(data);return}
     const {ref}=data;
     api<Order>(shop+'orders/'+ref.id,undefined,'GET',AbortSignal.timeout(10000)).then(order=>{
       if(location.pathname!=='/checkout/success')return;
       // Check against the authenticated order before dispatch. Session storage is only a hint.
       if(order.id!==ref.id||order.number!==ref.orderId||order.mode!==ref.mode||order.total!==ref.amount){
         set(null);return;
       }
       if(order.state!=='pending'||!order.checkout_available){
         navigate(url+'?id='+order.id,{replace:true});return;
       }
       set(data);
       if(order.mode==='TEST')void confirm(data);
     }).catch(()=>{set(data);fail('order')});
   }catch{set(null)}
 },[]);
 const back=result?url+'?id='+result.ref.id:url;
 return <section className="policy-flow">
   {result===undefined?<p role="status">주문 정보를 확인하고 있어요.</p>:
    !result?<><h1>주문을 확인할 수 없어요</h1><p role="alert">같은 탭에서 시작한 주문과 결제 정보가 일치하지 않아요. 추가 승인 요청은 보내지 않았어요.</p></>:
    !result.confirmation?<><h1>{result.cancelled?'결제창을 닫았어요':'카드 인증을 완료하지 못했어요'}</h1>
       <p>결제 승인을 요청하지 않았어요. 주문이 만료되기 전까지 주문 내역에서 다시 시도할 수 있어요.</p></>:
    failed==='order'?<><h1>주문을 불러오지 못했어요</h1><p role="alert">승인 요청을 보내지 않았어요. 로그인과 연결 상태를 확인한 뒤 주문 내역을 열어 주세요.</p></>:
    failed==='approval'?<><h1>승인 결과를 확인해 주세요</h1><p role="alert">결제를 반복하지 말고 주문 내역에서 상태를 확인하세요. 처리 중이면 PG 상태 재조회를 이용하세요.</p></>:
    busy?<><h1>{result.ref.mode==='TEST'?'테스트 결제 확인 중':'결제 확인 중'}</h1><p role="status">{money(result.ref.amount)} · 서버에서 승인 결과를 확인하는 동안 창을 유지해 주세요.</p></>:
    <><h1>카드 인증을 마쳤어요</h1><p>모집 1건 · {money(result.ref.amount)}</p>
      <button className="btn btn-primary" onClick={()=>confirm(result)}>결제 승인 요청하기</button></>}
   {(!busy||failed)&&<Link className="btn" to={back}>주문 내역으로 돌아가기</Link>}
 </section>;
}
type Order={checkout_available:boolean;payment_hold:boolean;needs_lookup:boolean;refundable:number;hints?:{state:string;attempts:number;created_at:string}[];refund:string;refunded:number;reserved:number;refunds:Refund[];alerts?:{kind:string}[];campaign_version:number;evidence:string;
 progress:{target:number;applicants:number;valid:number;selected:number;completed:number;shortage:number;ended:boolean};id:string;number:string;mode:string;total:number;state:string;created_at:string;expires_at:string;snapshot:Snapshot;
 consumed_at?:string|null;payment?:string;approved_amount?:number;receipt?:string;entitlement?:string;campaign_state:string;events:{kind:string;created_at:string;amount:number}[]};
const labels:Record<string,string>={reviewing:'검토 중',requested:'요청 접수',advised:'안내 완료',succeeded:'환불 완료',rejected:'반려',refunding:'환불 승인',pending:'결제 대기',processing:'처리 중',paid:'결제 완료',cancelled:'취소',expired:'만료',promotion:'무료 프로모션',approved:'승인 확인',partial:'부분 환불',refunded:'전액 환불',
 review:'운영 검토 필요',lookup:'거래 조회',retry_refund:'환불 재처리',unexpected_approval:'승인 요청 기록 대조',mismatch:'거래 내역 불일치',refund:'환불 확인',settlement:'정산 차이',participants:'기존 참여자 보호',publication:'공개 조건 확인',payment:'승인 확인',webhook:'결제 알림 확인',
 created:'생성',confirming:'승인 중',unknown:'상태 확인 중',failed:'실패',assigned:'배정',consumed:'사용',revoked:'회수',review_required:'운영 검토',issued:'권리 발급',scheduled:'예약',open:'모집 중',closed:'마감'};
const label=(v?:string)=>v?labels[v]??v:'없음';
type Refund={id:string;state:string;amount:number;reason:string;decision:string;context:{stage:string;suggestion:keyof typeof options};created_at:string};
function Refunds({o,admin,refresh}:{o:Order;admin:boolean;refresh:()=>void}){
 const [key]=useState(()=>crypto.randomUUID());
 const path=(admin?desk:shop)+'orders/'+o.id;
 const net=(o.approved_amount??0)-o.refunded;
 const s=o.progress;
 return <section>
 <h2>환불과 증빙</h2>
 {!!o.approved_amount&&<>
  <p>승인 {money(o.approved_amount)} · 환불 완료 {money(o.refunded)} · 순결제 {money(net)}</p>
  <p>검토·처리 중 {money(o.reserved)} · <strong>추가 요청 가능액 {money(o.refundable)}</strong></p>
  {o.needs_lookup?<p role="status">거래 내역 확인이 필요해요. PG 상태 재조회 후에도 그대로라면 운영자에게 주문번호를 알려 주세요.</p>:
   o.reserved>0&&<p role="status">진행 중인 요청이 끝난 뒤 추가 환불을 요청할 수 있어요.</p>}
 </>}
 <p>목표 {s.target}명 · 신청 {s.applicants}명 · 유효 {s.valid}명 · 선정 {s.selected}명 · 체험 완료 {s.completed}명 · 부족 {s.shortage}명 · {s.ended?'마감':'마감 전'}</p>
 {o.alerts?.map(x=><p key={x.kind}>확인 필요 · {label(x.kind)}</p>)}
 {o.refunds.map(x=><article key={x.id}>
  <h3>{label(x.state)} · {money(x.amount)}</h3><p>{date(x.created_at)} · {x.reason}</p><p>{x.decision}</p>
  {admin&&['requested','reviewing','unknown'].includes(x.state)&&<ActionForm secondary button="검토 결과 적용" onDone={refresh} run={f=>api(path+'/refunds/'+x.id,{...Object.fromEntries(f),amount:x.amount,campaign:o.campaign_state,protect:f.has('protect')})}>
    <p>요청 당시 {x.context.stage} · {options[x.context.suggestion]}</p>
    <Select label="조치" name="action" options={x.state==='unknown'?{retry:'기존 승인자가 조회 후 동일 요청 재처리'}:{review:'검토 시작',reject:'사유 작성 후 반려',approve:'시험 환불 승인'}}/>
    <Area name="reason" label="검토 사유 (구매자 공개)" required/>
    <Check name="protect" text="요청 금액, 진행 상태 및 기존 리뷰어 일정과 보상 보호 확인" required/></ActionForm>}
 </article>)}
 {!admin&&o.refundable>0&&<details><summary>환불 요청</summary>
 <ActionForm secondary button="환불 검토 요청" onDone={refresh} run={f=>api(path+'/refunds',{key,amount:Number(f.get('amount')),cause:f.get('cause'),reason:f.get('reason')})}>
  <label>요청액 (원)<input name="amount" type="number" min={1} max={o.refundable} step={1} defaultValue={o.refundable} required/></label>
  <small>남은 금액 전체가 입력돼 있어요. 일부만 요청하려면 금액을 줄여 주세요.</small>
  <Select name="cause" label="유형" options={{other:'기타',brand:'브랜드 사정',reviewer:'리뷰어 사정',shortfall:'모집 미달',system:'시스템 오류'}}/>
  <Area name="reason" label="사유 (개인정보·계좌번호 입력 금지)" required/>
  <p>요청만으로 모집이 중단되거나 환불이 확정되지는 않습니다.</p></ActionForm></details>}
 {admin&&o.entitlement==='consumed'&&['paid','partial','promotion'].includes(o.state)&&s.shortage>0&&<details><summary>미달 대응</summary>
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
 {o.state==='processing'&&<p role="status">승인 결과를 확인하고 있어요. {o.checkout_available?'다시 결제하지 말고 아래에서 PG 상태를 재조회하세요.':'다시 결제하지 말고 운영자에게 주문번호를 알려 주세요.'}</p>}
 {o.entitlement==='review_required'&&<p role="status">{o.campaign_state==='closed'&&!o.consumed_at?
  '모집이 열리지 않은 채 기간이 끝났어요. 구매 권리는 사용되지 않았고 운영 검토가 필요해요.':
  '운영자가 주문과 모집 조건을 확인 중이에요. 새로 결제하지 않아도 돼요.'}</p>}
 <Breakdown s={o.snapshot}/>
 {o.payment_hold&&<p role="alert">이 공고는 승인 내역을 확인 중이에요. 다시 결제하지 말고 운영자에게 주문번호를 알려 주세요.</p>}
 {!admin&&!o.payment_hold&&o.state==='pending'&&<>
  {!o.checkout_available?<button className="btn" disabled>결제 비활성</button>:
  <ActionForm run={()=>start(path,o)} onDone={refresh} button={o.mode==='MOCK'?'모의 결제 진행':o.mode==='PRODUCTION'?'결제창 열기':'테스트 결제창 열기'}>
    <p>모집 1건 · {money(o.total)} · {date(o.expires_at)}까지</p>
    {o.mode==='MOCK'&&mockCardPreview()&&<p>모의 카드로 이 모집 1건만 승인해요. 외부 결제창이 열리지 않고 금액도 청구되지 않아요.</p>}
    {o.mode==='TEST'&&<p>토스페이먼츠 테스트 상점이에요. 실제 청구 없이 카드 인증과 승인 절차를 확인해요.</p>}</ActionForm>}
  <ActionForm secondary run={()=>api(path+'/cancel',{})} onDone={refresh} button="미결제 주문 취소">{null}</ActionForm></>}
 {!admin&&!o.payment_hold&&['cancelled','expired'].includes(o.state)&&o.campaign_state==='approved'&&<Link className="btn" to={'/business/shop?campaign='+o.snapshot.campaign?.id}>새 견적 받기</Link>}
 {!admin&&!o.payment_hold&&o.entitlement==='assigned'&&o.campaign_state==='approved'&&(o.reserved||o.needs_lookup?
  <p role="status">환불과 거래 확인이 끝날 때까지 모집 공개를 보류합니다.</p>:<ActionForm button="모집 공개 또는 예약" run={async()=>{
   const result=await api<{blocked?:boolean}>(path+'/publish',{});
   if(result.blocked)throw new LocalError(409,'공개 조건이 바뀌어 운영자 검토를 요청했습니다.',{});
 }} onDone={refresh}><p>주문한 공고 1건을 공개합니다. 모집 시작 전이면 해당 시각에 맞춰 예약됩니다.</p></ActionForm>)}
 {o.checkout_available&&(o.state==='processing'||admin&&!!o.approved_amount||o.needs_lookup||o.refund==='unknown')&&<ActionForm secondary button="PG 상태 재조회" run={()=>api(path+'/recover',{})} onDone={refresh}>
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
 return <><h1>주문·결제</h1><p>모집 공고마다 한 번씩 결제합니다. MOCK·TEST 주문에는 실제 청구가 없으며 세무 증빙으로 쓸 수 없어요.</p>
 {id?<><Link to={base}>전체 주문</Link><View<Order> key={id} path={path+'/'+encodeURIComponent(id)}>{(o,refresh)=><Detail o={o} admin={admin} refresh={refresh}/>}</View></>:
 <><details><summary>주문 필터</summary><ActionForm secondary button="필터 적용" run={async f=>set(search(f))}>
 <div className="p2-grid"><Period value="all"/><Field name="campaign" label="캠페인명"/><Field name="product" label="상품 코드"/>
 <Select name="payment" label="결제" options={{'':'전체',pending:'미결제',processing:'처리 중',unknown:'확인 필요',failed:'실패',paid:'승인',cancelled:'취소',partial:'부분 환불',refunded:'전액 환불',expired:'만료',promotion:'무료'}}/>
 <Select name="refund" label="환불" options={{'':'전체',requested:'요청',reviewing:'검토',processing:'처리',unknown:'확인 필요',succeeded:'완료',rejected:'반려'}}/></div>
 </ActionForm></details><View<Order[]> key="all-orders" path={path+'?'+filter}>{rows=>rows.length?rows.map(o=><article key={o.id}>
 <h3><Link to={base+'?id='+o.id}>{o.snapshot.campaign?.title} · {label(o.state)}</Link></h3>
 <p>{o.number} · {date(o.created_at)}</p>
 <p>{o.snapshot.product.spec.name} · {money(o.total)} · PG {label(o.payment)} · {o.mode}</p>
 <p>환불 {label(o.refund)} · {money(o.refunded)} · 순결제 {money((o.approved_amount??0)-o.refunded)}</p></article>):<p>아직 주문이 없습니다.</p>}</View></>}</>;
}
