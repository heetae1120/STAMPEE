import {useEffect,useState} from 'react';
import { Link } from '../router';
import { api, displayTime, LocalError } from '../phase02/model';
import { DataState, useBusinessData } from '../business/model';
import { Badge, ConsoleForm } from '../admin/ui';
import { StampIcon } from '../components/ui';
import { Stat, StateView } from '../components/system';

// Balance, stock and redemptions come from the server ledger only.
// If the server fails, the error is shown and nothing falls back to the public demo store.
export interface RewardItem {version:number;digital?:boolean;id:string;name:string;description:string;cost:number;stock:number;per_account_limit:number|null;redeemed:number}
interface Catalog {items:RewardItem[];balance:number;enabled:boolean}
export interface Redemption {expires_on?:string;expired?:boolean;digital?:boolean;used_at?:string|null;id:string;item_id:string;item_name:string;cost:number;status:'requested'|'fulfilled'|'cancelled'|'rejected';decision_note:string;created_at:string;updated_at:string}

const statuses={requested:'처리 대기',fulfilled:'지급 완료',cancelled:'취소·환급',rejected:'반려·환급'};
const tones={requested:'info',fulfilled:'ok',cancelled:undefined,rejected:'warn'} as const;

// Why an item cannot be redeemed right now, or null when it can.
function blocked(item:RewardItem,catalog:Catalog){
 if(!catalog.enabled)return '지금은 교환을 잠시 멈췄어요';
 if(item.stock<1)return '품절';
 if(item.per_account_limit&&item.redeemed>=item.per_account_limit)return '교환 한도 도달';
 if(catalog.balance<item.cost)return '스탬프 '+(item.cost-catalog.balance)+'개 부족';
 return null;
}
function Receipt({order}:{order:Redemption|null}){
 return order?<p role="status" className="notice">{order.item_name} · {statuses[order.status]} <Link to={'/my/redemptions?id='+order.id}>이 교환 내역 보기</Link></p>:null;
}
function Redeem({item,catalog,refresh,receipt}:{item:RewardItem;catalog:Catalog;refresh:()=>void;receipt:(order:Redemption)=>void}){
 const [stale,setStale]=useState(false);
 const reason=blocked(item,catalog);
 if(stale)return <p role="alert" className="notice warn">상품 정보가 바뀌었어요. 새 내용을 확인한 뒤 다시 신청해 주세요.{' '}
  <button type="button" className="btn btn-sm" onClick={refresh}>최신 상품 확인</button></p>;
 if(reason)return <p className="ac-note rv-blocked">{reason}</p>;
 return <ConsoleForm button={'스탬프 '+item.cost+'개로 교환'} idempotent onDone={refresh}
  confirm={item.name+'을(를) 스탬프 '+item.cost+'개로 교환할까요? 처리 전에는 취소하면 스탬프를 돌려받아요.'}
  run={async f=>{
   try{
    receipt(await api<Redemption>('/reviewer/rewards/'+item.id+'/redeem',{
     idempotencyKey:f.get('key'),expectedCost:item.cost,expectedVersion:item.version
    }));
   }catch(error){
    if(error instanceof LocalError&&error.code==='VERSION_CONFLICT')setStale(true);
    throw error;
   }
  }}/>;
}
function ItemFacts({item}:{item:RewardItem}){
 return <p className="ac-note">{item.digital?'디지털 쿠폰 · 교환 내역에서 확인 · ':''}재고 {item.stock}개{item.per_account_limit?' · 1인 '+item.per_account_limit+'회 (사용 '+item.redeemed+'회)':''}</p>;
}
export function RewardShop({revision,refresh}:{revision:number;refresh:()=>void}){
 const [order,receipt]=useState<Redemption|null>(null);
 const data=useBusinessData<Catalog>('/reviewer/rewards?versioned=1',revision);
 return <><h1>리워드샵</h1>
  <p>모은 스탬프로 브랜드 상품을 골라 교환해요. 교환 가능 여부는 보유 스탬프와 남은 재고에 따라 달라져요.</p>
  <DataState state={data} retry={refresh}>{catalog=><>
   <div className="rv-shop-head"><Stat kind="stamp" label="사용 가능 스탬프" value={catalog.balance} note="적립·사용 내역 보기" to="/my/stamps"/>
    <Link to="/my/redemptions">교환 내역과 취소</Link></div>
   <Receipt order={order}/>
   {!catalog.enabled&&<p className="notice warn">지금은 교환을 잠시 멈췄어요. 스탬프는 그대로 남아 있어요.</p>}
   {catalog.items.length?<ul className="rv-list rv-reward-grid">{catalog.items.map(item=>{const reason=blocked(item,catalog);
    return <li key={item.id} className="rv-reward" data-blocked={reason?'':undefined}><div className="rv-reward-body">
     <h2><Link to={'/rewards/'+item.id}>{item.name}</Link></h2>
     {item.description&&<p>{item.description}</p>}
     <span className="rv-cost" aria-label={'필요 스탬프 '+item.cost+'개'}><StampIcon size={20}/>{item.cost}</span>
     <ItemFacts item={item}/>
     <div className="rv-reward-foot"><Redeem key={item.id+':'+item.version} receipt={receipt} item={item} catalog={catalog} refresh={refresh}/></div>
    </div></li>;})}</ul>
    :<StateView title="지금 교환할 수 있는 리워드가 없어요" actions={<Link className="btn btn-sm" to="/experiences">체험단 찾기</Link>}>새 상품이 들어오면 여기에 보여 드려요. 그동안 체험단으로 스탬프를 모아 두세요.</StateView>}
  </>}</DataState></>;
}
export function RewardDetail({id,revision,refresh}:{id:string;revision:number;refresh:()=>void}){
 const [order,receipt]=useState<Redemption|null>(null);
 const data=useBusinessData<Catalog>('/reviewer/rewards?versioned=1',revision);
 return <DataState state={data} retry={refresh}>{catalog=>{
  const item=catalog.items.find(x=>x.id===id);
  if(!item)return <><h1>리워드를 찾을 수 없어요</h1><p>판매가 끝났거나 없는 상품이에요. <Link to="/rewards">리워드샵으로</Link></p></>;
  return <><p><Link to="/rewards">리워드샵</Link></p><h1>{item.name}</h1>
   {item.description&&<p>{item.description}</p>}<p className="rv-cost"><StampIcon size={22}/>필요 스탬프 {item.cost}개</p><ItemFacts item={item}/>
   <p>사용 가능 스탬프 {catalog.balance}개 · 상품 옵션과 배송형 리워드는 아직 제공하지 않아요.</p>
   <Receipt order={order?.item_id===id?order:null}/>
   <Redeem key={item.id+':'+item.version} receipt={receipt} item={item} catalog={catalog} refresh={refresh}/></>;
 }}</DataState>;
}
function Voucher({id}:{id:string}){
 const [code,show]=useState('');
 useEffect(()=>{
  const hide=()=>show('');
  if(document.hidden)hide();
  const timer=setTimeout(hide,30000);
  document.addEventListener('visibilitychange',hide);
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',hide)};
 },[code]);
 return code?<p><strong style={{overflowWrap:'anywhere'}}>{code}</strong> <button className="btn btn-sm" onClick={()=>show('')}>숨기기</button></p>:
  <ConsoleForm button="쿠폰 번호 30초 보기" onDone={()=>{}} run={async()=>show((await api<{code:string}>('/reviewer/redemptions/'+id+'/reveal',{})).code)}/>;
}
export function Redemptions({query,revision,refresh}:{query:URLSearchParams;revision:number;refresh:()=>void}){
 const id=query.get('id'),after=query.get('after');
 const params=new URLSearchParams({paged:'1'});
 if(id!==null)params.set('id',id);
 else if(after)params.set('after',after);
 const data=useBusinessData<{rows:Redemption[];next:string|null}>('/reviewer/redemptions?'+params,revision);
 return <><h1>리워드 교환 내역</h1>
  {(id!==null||after)&&<p><Link to="/my/redemptions">전체 교환 내역</Link></p>}
  <p>처리 대기 중인 교환은 취소할 수 있고, 취소하거나 반려되면 사용한 스탬프를 한 번 돌려받아요.</p>
  <DataState state={data} retry={refresh}>{({rows,next})=>rows.length?<><ul className="rv-list">{rows.map(r=><li key={r.id}>
   <h2 className="h3">{r.item_name} <Badge tone={tones[r.status]}>{statuses[r.status]}</Badge></h2>
   <p className="ac-note">스탬프 {r.cost}개 · 신청 {displayTime(r.created_at)} · #{r.id.slice(0,8)}{r.status!=='requested'?' · 처리 '+displayTime(r.updated_at):''}</p>
   {r.expires_on&&<p>유효기간 {r.expires_on}까지 (한국 기준)</p>}
   {r.digital&&r.status==='fulfilled'&&(r.used_at?<p>사용 확인됨</p>:r.expired?<p>기간 만료 · 도움이 필요하면 문의해 주세요.</p>:<Voucher id={r.id}/>)}
   {r.decision_note&&r.status!=='requested'&&<p>{r.decision_note}</p>}
   {r.status==='requested'&&<ConsoleForm button="교환 취소" confirm="교환을 취소하고 스탬프를 돌려받을까요?" onDone={refresh}
    run={()=>api('/reviewer/redemptions/'+r.id+'/cancel',{})}/>}
  </li>)}</ul>
  {next&&<Link className="btn btn-sm" to={'/my/redemptions?after='+next}>이전 교환 내역</Link>}</>:<StateView title="아직 교환한 리워드가 없어요" actions={<Link className="btn btn-sm" to="/rewards">리워드샵 보기</Link>}>스탬프로 상품을 교환하면 처리 상태가 여기에 보여요.</StateView>}</DataState></>;
}
