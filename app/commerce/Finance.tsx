import {managed} from '../auth/managed';
import {useState} from 'react';
import {api,LocalError} from '../phase02/model';
import {ActionForm,Field,Area,Select} from '../phase02/forms';
import {View,Check,date} from '../compliance/Common';
import {money} from '../business/model';
import {Link} from '../router';
import {desk} from './Catalog';

const stages={unpaid:'결제 전',before:'모집 전',open:'모집 중',closed:'마감 후',selected:'선정 후',experience:'체험 중',reviews:'리뷰 완료',completed:'캠페인 종료',shortfall:'미달',brand:'브랜드 귀책',reviewer:'리뷰어 귀책',system:'시스템 오류'};
export const options={review:'운영 검토',full:'전액 검토',partial:'부분 검토',extend:'기간 연장',support:'추가 모집',deny:'불가 사유 검토',stop:'모집 중단'};
export function RefundPolicy({refresh,version}:{refresh:()=>void;version:number}){
 return <details><summary>환불 정책 · {version?'v'+version:'미설정'}</summary>
 <p>각 항목은 심사 권고입니다. 기준이 충돌하면 운영자가 검토합니다. 요청자 본인 승인은 항상 차단됩니다.</p>
 <ActionForm secondary button="환불 정책 새 버전 저장" onDone={refresh} run={f=>api(desk+'policy',{version,spec:{
  terms:f.get('terms'),approved:f.has('approved'),separate:f.has('separate'),rules:Object.fromEntries(Object.keys(stages).map(k=>[k,f.get(k)]))}})}>
 <Area name="terms" label="구매자에게 표시할 전체 기준" required/>
 <div className="p2-grid">{Object.entries(stages).map(([k,v])=><Select name={k} key={k} label={v} options={options}/>)}</div>
 <Check name="separate" text="검토 담당자와 최종 승인자도 분리"/>
 <Check name="approved" text="정책 승인"/></ActionForm></details>;
}
export function Period({value}:{value:string}){
 return <><Select name="period" label="기간 (한국 시간)" value={value} options={{today:'오늘',yesterday:'어제','7d':'최근 7일','30d':'최근 30일',this_month:'이번 달',last_month:'지난달',custom:'직접 선택',all:'전체'}}/>
 <Field name="from" label="직접 선택 시작일" type="date"/><Field name="to" label="종료일" type="date"/></>;
}
export const search=(f:FormData)=>new URLSearchParams(Array.from(f,([k,v])=>[k,String(v)])).toString();
const costs={fee:'PG 수수료',labor:'운영 인건비',reward:'리워드 원가',shipping:'배송비',support:'고객지원',campaign:'캠페인 직접비',acquisition:'고객 획득',other:'기타'};
type Cost=keyof typeof costs;
type Entry={reference:string;approved:number;cancelled:number;fee:number;expected:number;actual:number|null;due_date:string;received_date:string|null};
type Statement={[K in keyof Entry]:Entry[K]|null}&{id:string;title:string;number:string;approved_amount:number|null;refunded:number;net:number;
 difference:number|null;match:string;errors:string[];direct:{category:Cost;amount:number|null;basis:string}[];estimated:boolean;contribution:number|null};
type Group={label:string;amount:number;count:number}[];
type Report={summary:Record<string,number|null>;mode:string;period:{text:string};brands:Group;products:Group;options:Group;settlements?:Statement[];
 operating?:{category:string;basis:string;amount:string}[];redemptions?:{known:string;stamps:string;missing:string};diagnostic:{testKeys:boolean}};
const metrics:Record<string,string>={gross:'총 승인액',refunded:'취소·환불액',net:'순결제액',supply:'승인 공급가액',vat:'승인 부가세',discount:'유료 쿠폰 할인',orders:'유료 주문',free:'무료 주문',success:'결제 성공',failed:'결제 실패',average:'캠페인 평균',repurchase:'브랜드 재구매율',failureRate:'결제 실패율',refundRate:'금액 환불률'};
const amount=(n:number|null)=>n==null?'미확인':money(n);
function StatementEntry({x,mode,refresh}:{x:Statement;mode:string;refresh:()=>void}){
 return <details><summary>시험 정산 한 건 입력</summary>
 <p>공급자 자료에 적힌 주문별 누계를 입력하세요. 정정할 때는 새 자료 번호를 사용하세요. 주문 승인이나 환불 상태는 바뀌지 않습니다.</p>
 <ActionForm secondary button="누적 정산 저장" onDone={refresh} run={async f=>{
   const received=f.get('received')||null,actual=f.get('actual')===''?null:Number(f.get('actual'));
   if((received===null)!==(actual===null))throw new LocalError(422,'입금액과 입금일을 함께 입력하거나 둘 다 비워 주세요.',{});
   await api(desk+'statements',{rows:[{number:x.number,mode,reference:f.get('reference'),due:f.get('due'),received,actual,
    approved:Number(f.get('approved')),cancelled:Number(f.get('cancelled')),fee:Number(f.get('fee')),expected:Number(f.get('expected'))}]});
 }}>
  <div className="p2-grid">
   <label>자료 번호<input name="reference" required maxLength={40} pattern="[A-Za-z0-9_\-]+" placeholder="영문, 숫자, 밑줄, 하이픈"/></label>
   <Field name="due" type="date" label="정산 예정일" required/>
   {Object.entries({approved:'승인 누계',cancelled:'취소 누계',fee:'수수료',expected:'정산 예정액',actual:'확인 입금액 (선택)'}).map(([key,title])=>
    <label key={key}>{title} (원)<input name={key} type="number" min={0} max={1000000000} step={1} required={key!=='actual'}/></label>)}
   <Field name="received" type="date" label="입금일 (선택)"/>
  </div>
  <small>입금을 확인하기 전에는 입금액과 입금일을 모두 비워 두세요. 0원을 입력하면 입금액을 0원으로 확정합니다.</small>
 </ActionForm></details>;
}
function Settlement({x,mode,refresh}:{x:Statement;mode:string;refresh:()=>void}){
 const [key]=useState(()=>crypto.randomUUID());
 const [history,showHistory]=useState(false);
 return <details><summary>{x.title} · {x.match} · 차이 {amount(x.difference)}
  <br/>{x.approved_amount?'승인 '+amount(x.approved_amount):'승인 내역 없음'} · {x.number}</summary>
 <Link to={'/admin/orders?id='+x.id}>{x.number}</Link>
 <p>내부 승인 {amount(x.approved_amount)} · 환불 {amount(x.refunded)} · 순결제 {amount(x.net)}</p>
 {x.errors.length>0&&<p role="alert">{x.errors.join(' · ')}</p>}
 <p>PG 승인 {amount(x.approved)} · 취소 {amount(x.cancelled)} · 수수료 {amount(x.fee)}</p>
 <p>예정 {amount(x.expected)} {x.due_date} · 확인 {amount(x.actual)} {x.received_date} · {x.reference}</p>
 {x.reference&&<details onToggle={e=>showHistory(e.currentTarget.open)}><summary>정산 자료 이력</summary>
  {history&&<View<(Entry&{created_at:string})[]> path={desk+'orders/'+x.id+'/statements'}>{entries=>entries.map(s=>
    <article key={s.reference}><h4>{s.reference} · {date(s.created_at)}</h4>
    <p>승인 {amount(s.approved)} · 취소 {amount(s.cancelled)} · 수수료 {amount(s.fee)}</p>
    <p>예정 {amount(s.expected)} {s.due_date} · 입금 {amount(s.actual)} {s.received_date}</p></article>)}</View>}
 </details>}
 {['MOCK','TEST'].includes(mode)&&<StatementEntry x={x} mode={mode} refresh={refresh}/>}
 <h3>직접비와 공헌이익</h3>
 {x.direct.map(c=><p key={c.category}>{costs[c.category]} · {amount(c.amount)} {c.amount!==null&&(c.basis==='actual'?'실제':'추정')}</p>)}
 <strong>공헌이익 {x.contribution===null?'산출 불가':(x.estimated?'추정 ':'')+money(x.contribution)}</strong>
 {!!x.approved_amount&&<ActionForm secondary button="직접비 등록" onDone={refresh} run={f=>api(desk+'orders/'+x.id+'/cost',{key,category:f.get('category'),basis:f.get('basis'),amount:Number(f.get('amount'))})}>
 <Select name="category" label="항목" options={costs}/><Select name="basis" label="구분" options={{estimated:'추정',actual:'실제'}}/>
 <Field name="amount" type="number" label="추가 비용 (원)" required/></ActionForm>}
 </details>;
}
export function Finance(){
 const [query,set]=useState('');
 const [status,filter]=useState('');
 return <><h1>매출과 정산 대사</h1>
 <ActionForm button="실적 조회" run={async f=>set(search(f))}><div className="p2-grid"><Period value="30d"/></div></ActionForm>
 <View<Report> path={desk+'finance?'+query}>{(d,refresh)=><>
  <p>{d.mode} · {d.period.text} · {d.mode==='OFF'?'거래 비활성':d.mode==='PRODUCTION'?'운영 거래':'시험 거래'} 순결제액과 공헌이익은 회계상 매출이나 순이익과 다릅니다.</p>
  <section><h2>승인·환불 시점 기준</h2><ul className="ui-rows">{Object.entries(metrics).map(([k,v])=>{
   const n=d.summary[k];return <li key={k}>{v} <strong>{n==null?'산출 불가':v.endsWith('율')||v.endsWith('률')?n+'%':['orders','free','success','failed'].includes(k)?n+'건':money(n)}</strong></li>;
  })}</ul></section>
  {Object.entries({상품:d.products,옵션:d.options,브랜드:d.brands}).map(([k,g])=><section key={k}><h2>{k}별 판매</h2>{g.length?g.map(x=><p key={x.label}>{x.label} · {x.count} · {money(x.amount)}</p>):'판매 없음'}</section>)}
  {d.settlements&&<section><h2>주문일 기준 정산</h2>
   <ActionForm secondary button="정산 자료 등록" onDone={refresh} run={async f=>{
    const file=f.get('file') as File;
    if(file.size>60000)throw new LocalError(422,'60KB 이하의 파일을 선택하세요.',{});
    let rows;
    try{rows=JSON.parse(await file.text())}catch{throw new LocalError(422,'JSON 형식을 확인하세요.',{})}
    await api(desk+'statements',{rows});
   }}><label>주문별 누적 자료 (JSON 배열, 최대 100건)<input type="file" name="file" accept=".json" required/></label>
   <small>reference, mode, number, approved, cancelled, fee, expected, actual, due, received 순으로 필드를 확인하세요. 미입금이면 actual과 received에 null을 사용합니다.</small>
   </ActionForm>
   <p>차이는 확인 입금액에서 정산 예정액을 뺀 값입니다. 입금액을 확인한 뒤에만 일치로 표시합니다.</p>
   <Select name="match" label="대사 상태" value={status} onChange={filter} options={Object.fromEntries(['','차이 확인','미확인','일치'].map(k=>
    [k,(k||'전체')+' '+d.settlements!.filter(x=>!k||x.match===k).length+'건']))}/>
   {!d.settlements.some(x=>!status||x.match===status)&&<p>해당하는 주문이 없습니다.</p>}
   {d.settlements.filter(x=>!status||x.match===status).map(x=><Settlement key={x.id} x={x} mode={d.mode} refresh={refresh}/>)}</section>}
  {d.redemptions&&<section><h2>공통 리워드 비용</h2>
   <p>교환 스탬프 {d.redemptions.stamps??0}개 · 확인 원가 {d.redemptions.known??'미확인'} · 원가 누락 {d.redemptions.missing}건</p>
   <p>관련 월의 공통 비용은 캠페인별로 자동 배분하지 않습니다.</p>
   {d.operating?.map(x=><p key={x.category+x.basis}>{x.category} · {x.basis} · {x.amount}원</p>)}</section>}
  <section><h2>결제 연동 진단</h2>
  {!managed&&<><p>{d.mode==='OFF'?'PG 미설정 또는 비활성':d.mode} · 로컬 Mock 검증 완료 · 토스 시험 연동 코드 구현</p>
  <p>테스트 키 {d.diagnostic.testKeys?'등록':'미등록'} · 실제 PG 테스트 미검증 · 운영 심사 대기</p></>}
  <p>운영 결제 비활성 · 운영 준비 미완료 · 운영 미검증</p></section>
 </>}</View></>;
}
