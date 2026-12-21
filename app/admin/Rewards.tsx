import {useState} from 'react';
import { Link, navigate } from '../router';
import { displayTime } from '../phase02/model';
import { DataState, useBusinessData } from '../business/model';
import { can, number, send, type ConsoleSession } from './model';
import { Badge, Check, ConsoleForm, Disclosure, Input, TextArea } from './ui';
import { ScrollArea } from '../components/system';

interface Item {reserved:number;fulfilled:number;digital:boolean;supplier:string;payer:string;unit_cost?:number|null;id:string;name:string;description:string;cost:number;stock:number;per_account_limit:number|null;active:boolean;version:number;movement_total:number}
interface Redemption {expires_on?:string;expired?:boolean;digital:boolean;used_at:string|null;supplier:string;payer:string;id:string;account_id:string;nickname:string;item_name:string;cost:number;status:string;decision_note:string;created_at:string;updated_at:string}
interface Movement {id:string;delta:number;kind:string;reason:string;actor_id:string|null;created_at:string}
interface Ledger {account:{id:string;nickname:string};balance:number;entries:{id:string;amount:number;reason:string;created_at:string;source:string;campaign_title:string|null;adjusted_by:string|null}[]}
const statusNames:Record<string,string>={requested:'처리 대기',fulfilled:'지급 완료',cancelled:'취소·환급',rejected:'반려·환급',all:'전체'};
const sources:Record<string,string>={review:'리뷰 승인',redemption:'교환 차감',refund:'교환 환급',adjustment:'운영 보정',legacy_adjustment:'이전 보정'};
const tone=(s:string)=>s==='fulfilled'?'ok':s==='requested'?'warn':undefined;

function itemBody(f:FormData,version?:number){
 const limit=String(f.get('perAccountLimit')??'');
 return {id:f.get('id'),name:f.get('name'),description:f.get('description'),cost:Number(f.get('cost')),
  digital:f.has('digital'),supplier:f.get('supplier'),payer:f.get('payer'),
  ...(f.has('unitCost')?{unitCost:f.get('unitCost')?Number(f.get('unitCost')):null}:{}),
  perAccountLimit:limit?Number(limit):null,active:f.has('active'),version,reason:f.get('reason')||undefined};
}
function ItemFields({item,session}:{item?:Item;session:ConsoleSession}){
 return <div className="ac-fields">
  {!item&&<Input label="상품 ID (영문 소문자·숫자·하이픈)" name="id" required/>}
  <Input label="상품명" name="name" value={item?.name} required/>
  <Input label="필요 스탬프" name="cost" type="number" min={1} value={item?.cost} required/>
  <Input label="1인 교환 한도 (비우면 제한 없음)" name="perAccountLimit" type="number" min={1} value={item?.per_account_limit}/>
  <TextArea label="설명" name="description" value={item?.description}/>
  {__HOSTED__&&<>
   {item?(item.digital&&<><input type="hidden" name="digital" value="1"/><p>디지털 쿠폰 · 번호 수동 지급</p></>):<Check label="디지털 쿠폰 (공급처·비용 부담 주체 필수)" name="digital"/>}
   <Input label="공급처" name="supplier" value={item?.supplier}/>
   <Input label="비용 부담 주체" name="payer" value={item?.payer}/>
  </>}
  {can(session,'cost.manage')&&can(session,'cost.read')&&<Input label="개당 원가 (원, 미정은 비움)" name="unitCost" type="number" min={0} value={item?.unit_cost}/>}
  <Check label="리뷰어에게 공개" name="active" checked={item?.active}/>
 </div>;
}
function StockChange({item,remaining}:{item:Item;remaining?:number}){
 const [count,set]=useState(0);
 const projected=count*(item.unit_cost??0);
 return <div className="ac-fields">
   <label>증감 수량 (출고·폐기는 음수)<input name="delta" type="number" required onChange={e=>set(e.currentTarget.valueAsNumber)}/></label>
   {count>0&&item.unit_cost!==undefined&&<p role="status" className="ac-note">
     {item.unit_cost==null?'원가 미등록':<>입고 원가 {number(projected)}원 · {remaining==null?'이번 달 예산 미등록':
       projected>remaining?'예산 초과 예상 · 부담 주체와 협찬 내역을 확인하세요.':'이번 달 기록 기준 예산 이내'}</>}
   </p>}
 </div>;
}
function StockHistory({id,revision}:{id:string;revision:number}){
 const rows=useBusinessData<Movement[]>('/admin/console/rewards/'+id+'/stock',revision);
 return <DataState state={rows}>{list=>list.length?<ul className="ac-rows">{list.map(m=><li key={m.id}>
  <span>{m.delta>0?'+':''}{m.delta} · {m.reason}</span><span className="ac-note">{m.actor_id??'시스템'} · {displayTime(m.created_at)}</span></li>)}</ul>
  :<p className="ac-note">재고 기록이 없어요.</p>}</DataState>;
}
function LedgerView({account,revision,refresh,session}:{account:string;revision:number;refresh:()=>void;session:ConsoleSession}){
 const data=useBusinessData<Ledger>('/admin/console/stamps/'+encodeURIComponent(account),revision);
 return <DataState state={data} retry={refresh}>{l=><section className="ac-panel">
  <h2>{l.account.nickname} 원장 · 잔액 <span className="num">{number(l.balance)}</span></h2>
  <p className="ac-note">잔액은 아래 기록의 합계예요. 기록은 고치거나 지울 수 없고, 바로잡을 때는 보정 기록을 새로 남겨요.</p>
  {can(session,'stamp.adjust')&&<Disclosure className="ac-more" summary="스탬프 보정">
   <ConsoleForm idempotent button="보정 기록 추가" onDone={refresh} confirm="스탬프 보정 기록을 추가할까요? 추가한 기록은 지울 수 없어요."
    run={f=>send('/admin/console/stamps/adjust',{accountId:l.account.id,amount:Number(f.get('amount')),reason:f.get('reason'),idempotencyKey:String(f.get('key'))})}>
    <div className="ac-fields"><Input label="수량 (차감은 음수, 최대 ±1000)" name="amount" type="number" min={-1000} max={1000} required/></div>
    <TextArea label="보정 사유 (리뷰어 알림과 감사 로그에 남아요)" name="reason" required/>
   </ConsoleForm></Disclosure>}
  <ScrollArea className="ac-table-wrap"><table className="ac-table"><thead><tr><th>일시</th><th>구분</th><th>증감</th><th>내용</th></tr></thead>
   <tbody>{l.entries.map(e=><tr key={e.id}><td>{displayTime(e.created_at)}</td><td>{sources[e.source]??e.source}</td>
    <td className="num">{e.amount>0?'+':''}{e.amount}</td><td>{e.reason}{e.campaign_title?' · '+e.campaign_title:''}{e.adjusted_by?' · '+e.adjusted_by:''}</td></tr>)}</tbody>
  </table></ScrollArea>
 </section>}</DataState>;
}
export default function Rewards({query,revision,refresh,session}:{query:URLSearchParams;revision:number;refresh:()=>void;session:ConsoleSession}){
 const id=query.get('id'),after=query.get('after'),status=query.get('status')??'requested', account=query.get('account')??'', q=query.get('q')??'';
 const rewards=useBusinessData<{next:string|null;lowStock:number;items:Item[];redemptions:Redemption[];budget?:{remaining:number}}>(can(session,'reward.read')?'/admin/console/rewards?status='+encodeURIComponent(status)+(id!==null?'&id='+encodeURIComponent(id):after?'&after='+encodeURIComponent(after):''):'',revision);
 const accounts=useBusinessData<{account_id:string;nickname:string;balance:number;entries:number;last_entry:string|null}[]>(
  can(session,'stamp.read')?'/admin/console/stamps?q='+encodeURIComponent(q):'',revision);
 const link=(next:Record<string,string>)=>'/admin/rewards?'+new URLSearchParams(Object.fromEntries(Object.entries({status,account,q,...next}).filter(([,v])=>v)));
 return <>
  <h1 className="h1">스탬프·리워드</h1>
  {can(session,'reward.read')&&<DataState state={rewards} retry={refresh}>{d=><>
   <section className="ac-panel"><div className="ac-head"><h2>교환 신청</h2>
    <nav className="ac-seg" aria-label="교환 상태">{Object.entries(statusNames).map(([key,name])=>
     <Link key={key} to={link({status:key})} aria-current={id===null&&key===status?'true':undefined}>{name}</Link>)}</nav></div>
    {id!==null&&<p>선택한 교환 한 건만 표시 중입니다. <Link to={link({status:'all'})}>전체 교환 내역</Link></p>}
    <p className="ac-note">교환 신청 시 스탬프가 차감되고 재고가 예약돼요. 반려하면 같은 수량을 한 번만 환급하고 재고를 되돌려요. 지급 완료는 되돌릴 수 없어요.</p>
    {after&&<p><Link to={link({status})}>첫 교환 목록</Link></p>}
    {d.redemptions.length?<ul className="ac-rows ac-inbox">{d.redemptions.map(r=><li key={r.id}>
     <div className="ac-inbox-main"><p className="ac-inbox-tags"><Badge tone={tone(r.status)}>{statusNames[r.status]}</Badge></p>
      <p className="ac-inbox-title">{r.item_name} · 스탬프 {r.cost}</p>
      <p className="ac-note">{r.nickname} · #{r.id.slice(0,8)} · 신청 {displayTime(r.created_at)}{r.decision_note?' · '+r.decision_note:''}</p></div>
     {r.digital&&<p className="ac-note">공급 {r.supplier} · 비용 {r.payer}{r.expires_on&&' · '+r.expires_on+'까지'}{r.expired&&' · 기간 만료'}{r.used_at?' · 사용 확인됨':''}</p>}
     {r.digital&&r.status==='fulfilled'&&!r.expired&&!r.used_at&&can(session,'reward.fulfill')&&<ConsoleForm button="사용 확인" confirm="공급처에서 사용을 확인했나요? 이후 번호가 숨겨집니다." onDone={refresh} run={()=>send('/admin/console/redemptions/'+r.id+'/used',{})}/>}
     {r.status==='requested'&&can(session,'reward.fulfill')&&<Disclosure className="ac-more" summary="교환 처리">
      <ConsoleForm button="지급 완료로 처리" onDone={refresh} confirm="지급 완료로 처리할까요? 처리 후에는 되돌릴 수 없어요."
       run={f=>send('/admin/console/redemptions/'+r.id+'/fulfilled',r.digital?{voucher:f.get('voucher'),expires:f.get('expires')}:{reason:f.get('reason')})}>
       {r.digital?<><label>유효기간 (한국 기준, 운영 필수)<input name="expires" type="date"/></label><label>쿠폰 번호 (영문·숫자 8자 이상)<input name="voucher" autoComplete="off" type="password" required maxLength={96}/></label></>:<TextArea label="처리 메모" name="reason"/>}</ConsoleForm>
      <ConsoleForm button="반려하고 환급" onDone={refresh} confirm="반려하고 스탬프를 환급할까요?"
       run={f=>send('/admin/console/redemptions/'+r.id+'/rejected',{reason:f.get('reason')})}><TextArea label="반려 사유 (리뷰어에게 안내돼요)" name="reason" required/></ConsoleForm>
     </Disclosure>}
    </li>)}</ul>:<p className="muted">이 상태의 교환 신청이 없어요.</p>}
    {d.next&&<Link className="btn btn-sm" to={link({after:d.next})}>다음 교환 목록</Link>}
   </section>
   <section className="ac-panel"><h2>리워드 상품과 재고</h2>
    <p className="ac-note">공개 상품의 남은 재고가 {d.lowStock}개 이하면 표시해요. 예약 수량은 이미 재고에서 빠져 있어요.</p>
    {d.items.length?<ul className="ac-rows ac-inbox">{d.items.map(item=><li key={item.id}>
     <div className="ac-inbox-main"><p className="ac-inbox-tags"><Badge tone={item.active?'ok':undefined}>{item.active?'공개':'비공개'}</Badge>
      {item.active&&item.stock<=d.lowStock&&<Badge tone="warn">재고 {item.stock}</Badge>}{item.stock!==item.movement_total&&<Badge tone="bad">재고 기록 불일치</Badge>}</p>
      <p className="ac-inbox-title">{item.name}</p>
      <p className="ac-note">{item.id} · 스탬프 {item.cost} · 재고 {item.stock}{item.per_account_limit?' · 1인 '+item.per_account_limit+'회':''}</p>
      <p className="ac-note">예약 {item.reserved}개 · 지급 누계 {item.fulfilled}개 · 재고 기록 합계 {item.movement_total}개</p></div>
     {can(session,'reward.manage')&&<Disclosure className="ac-more" summary="상품 수정">
      <ConsoleForm button="상품 저장" onDone={refresh} run={f=>send('/admin/console/rewards/'+item.id,itemBody(f,item.version),'PATCH')}>
       <ItemFields item={item} session={session}/><p className="ac-note">가격을 바꿔도 이미 신청한 교환은 신청 때 가격 그대로예요.</p></ConsoleForm></Disclosure>}
     {can(session,'reward.inventory')&&<Disclosure className="ac-more" summary="재고 조정">
      <ConsoleForm idempotent button="재고 기록 추가" onDone={refresh} run={f=>send('/admin/console/rewards/'+item.id+'/stock',
       {delta:Number(f.get('delta')),reason:f.get('reason'),idempotencyKey:String(f.get('key'))})}>
       <StockChange item={item} remaining={d.budget?.remaining}/>
       <TextArea label="조정 사유" name="reason" required/></ConsoleForm></Disclosure>}
     <Disclosure className="ac-more" summary="재고 기록"><StockHistory id={item.id} revision={revision}/></Disclosure>
    </li>)}</ul>:<p className="muted">등록된 리워드 상품이 없어요.</p>}
    {can(session,'reward.manage')&&<Disclosure className="ac-more" summary="새 상품 등록">
     <ConsoleForm button="상품 등록" onDone={refresh} run={f=>send('/admin/console/rewards',itemBody(f))}>
      <ItemFields session={session}/><p className="ac-note">새 상품은 재고 0으로 시작해요. 재고 조정으로 입고 기록을 남겨 주세요.</p></ConsoleForm></Disclosure>}
   </section>
  </>}</DataState>}
  {can(session,'stamp.read')&&<section className="ac-panel"><h2>스탬프 원장</h2>
   <form className="ac-filters" onSubmit={e=>{e.preventDefault();navigate(link({q:String(new FormData(e.currentTarget).get('q')??''),account:''}),{replace:true,keepScroll:true});}}>
    <label>리뷰어 검색<input name="q" defaultValue={q}/></label><button className="btn btn-sm">검색</button></form>
   <DataState state={accounts} retry={refresh}>{rows=><ScrollArea className="ac-table-wrap"><table className="ac-table">
    <thead><tr><th>리뷰어</th><th>잔액</th><th>기록 수</th><th>마지막 기록</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.account_id}><td><Link to={link({account:r.account_id})} className="link">{r.nickname}</Link></td>
     <td className="num">{number(r.balance)}</td><td className="num">{r.entries}</td><td>{r.last_entry?displayTime(r.last_entry):'-'}</td></tr>)}</tbody>
   </table></ScrollArea>}</DataState>
  </section>}
  {account&&can(session,'stamp.read')&&<LedgerView account={account} revision={revision} refresh={refresh} session={session}/>}
 </>;
}
