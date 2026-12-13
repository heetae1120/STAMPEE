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
 <ActionForm key={q.id} button="주문 만들기" run={async f=>{
   const order=await api<{id:string}>(shop+'orders',{quote:q.id,amount:q.snapshot.total,accept:f.has('accept')});
   navigate(url+'?id='+order.id);
 }}>
 <Check name="accept" required text="상품 내용, 금액, 서비스 약관 및 취소·환불 조건을 확인하고 동의합니다."/></ActionForm>;

type Checkout={orderId:string;mode:string;amount:number;clientKey:string;successUrl:string;failUrl:string};
type SDK=(key:string)=>{payment:(opts:{customerKey:string})=>{requestPayment:(args:object)=>Promise<void>}};
declare global{interface Window{TossPayments?:SDK}}
async function start(path:string){
 const p=await api<Checkout>(path+'/checkout',{});
 if(p.mode==='MOCK')return api(shop+'confirm',p);
 if(p.mode!=='TEST')throw new LocalError(403,'결제가 비활성 상태입니다.',{});
 try{
  if(!window.TossPayments)await new Promise<void>((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='https://js.tosspayments.com/v2/standard';
   script.onload=()=>resolve();script.onerror=reject;document.head.append(script);
  });
  await window.TossPayments!(p.clientKey).payment({customerKey:'ANONYMOUS'}).requestPayment({
    method:'CARD',amount:{currency:'KRW',value:p.amount},orderName:'STAMPY 모집 서비스 시험',orderId:p.orderId,
    successUrl:p.successUrl,failUrl:p.failUrl});
 }catch{throw new LocalError(409,'결제창이 닫혔거나 연결에 실패했습니다. 주문 상태를 확인하세요.',{})}
}
export default function Callback(){
 const [params]=useState(()=>new URLSearchParams(location.search));
 useEffect(()=>{history.replaceState(null,'',location.pathname)},[]);
 const ok=location.pathname==='/checkout/success'&&params.has('paymentKey');
 return <section className="policy-flow"><h1>{ok?'시험 결제 승인 대기':'결제창 종료 또는 인증 실패'}</h1>
 {ok&&<ActionForm button="서버에서 결제 확인" run={async()=>{
   const r=await api<{id:string}>(shop+'confirm',{orderId:params.get('orderId'),paymentKey:params.get('paymentKey'),amount:Number(params.get('amount'))});
   navigate(url+'?id='+r.id);
 }}><p>서버의 승인 확인 후 주문에 반영합니다.</p></ActionForm>}
 <Link to={url}>주문 내역으로 돌아가기</Link></section>;
}
type Order={id:string;number:string;mode:string;total:number;state:string;created_at:string;expires_at:string;snapshot:Snapshot;
 payment?:string;approved_amount?:number;receipt?:string;entitlement?:string;campaign_state:string;events:{kind:string;created_at:string;amount:number}[]};
const labels:Record<string,string>={pending:'결제 대기',processing:'처리 중',paid:'결제 완료',cancelled:'취소',expired:'만료',promotion:'무료 프로모션',approved:'승인 확인',partial:'부분 환불',refunded:'전액 환불',
 created:'생성',confirming:'승인 중',unknown:'상태 확인 중',failed:'실패',assigned:'배정',consumed:'사용',revoked:'회수',review_required:'운영 검토',issued:'권리 발급',scheduled:'예약',open:'모집 중',closed:'마감'};
const label=(v?:string)=>v?labels[v]??v:'없음';
function Detail({o,admin,refresh}:{o:Order;admin:boolean;refresh:()=>void}){
 const path=(admin?desk:shop)+'orders/'+o.id;
 return <>
 <h2>{label(o.state)} · {o.mode}</h2><p>{o.number} · {date(o.created_at)}</p>
 <p>PG 처리 {label(o.payment)} · 권리 {label(o.entitlement)} · 캠페인 {label(o.campaign_state)}</p>
 <Breakdown s={o.snapshot}/>
 {!admin&&o.state==='pending'&&<>
  <ActionForm run={()=>start(path)} onDone={refresh} button={o.mode==='MOCK'?'모의 결제 진행':'테스트 결제창 열기'}>
    <p>{date(o.expires_at)}까지 · {money(o.total)}</p></ActionForm>
  <ActionForm secondary run={()=>api(path+'/cancel',{})} onDone={refresh} button="미결제 주문 취소">{null}</ActionForm></>}
 {!admin&&o.entitlement==='assigned'&&o.campaign_state==='approved'&&<ActionForm button="모집 공개 또는 예약" run={async()=>{
   const result=await api<{blocked?:boolean}>(path+'/publish',{});
   if(result.blocked)throw new LocalError(409,'공개 조건이 바뀌어 운영자 검토를 요청했습니다.',{});
 }} onDone={refresh}><p>시작일이 미래이면 예약됩니다.</p></ActionForm>}
 {(o.state==='processing'||admin&&o.approved_amount)&&<ActionForm secondary button="PG 상태 재조회" run={()=>api(path+'/recover',{})} onDone={refresh}>
  <p>중복 결제 없이 거래를 다시 조회합니다.</p></ActionForm>}
 {o.receipt?<a href={o.receipt} rel="noreferrer" target="_blank">시험 영수증 보기</a>:<p>발급된 PG 영수증 없음</p>}
 <details><summary>거래 이력</summary>{o.events.map((e,i)=><p key={i}>{date(e.created_at)} · {label(e.kind)} {e.amount?money(e.amount):''}</p>)}</details></>;
}
export function Orders({admin=false}:{admin?:boolean}){
 const {query}=useLocation(),id=query.get('id'),base=admin?'/admin/orders':url;
 const path=(admin?desk:shop)+'orders';
 return <><h1>주문·결제</h1><p>시험 전용 · 실제 금전 거래와 세무 증빙 효력이 없습니다.</p>
 {id?<><Link to={base}>전체 주문</Link><View<Order> path={path+'/'+encodeURIComponent(id)}>{(o,refresh)=><Detail o={o} admin={admin} refresh={refresh}/>}</View></>:
 <View<Order[]> path={path}>{rows=>rows.length?rows.map(o=><article key={o.id}>
 <h3><Link to={base+'?id='+o.id}>{o.snapshot.campaign?.title} · {label(o.state)}</Link></h3>
 <p>{o.number} · {date(o.created_at)}</p>
 <p>{o.snapshot.product.spec.name} · {money(o.total)} · PG {label(o.payment)} · {o.mode}</p></article>):<p>아직 주문이 없습니다.</p>}</View>}</>;
}
