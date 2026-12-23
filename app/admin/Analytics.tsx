import { useState } from 'react';
import { Link, navigate } from '../router';
import { categories, LocalError } from '../phase02/model';
import { DataState, saveCsv, useBusinessData } from '../business/model';
import { Bars, count, delta, hours, Notes, Panel, PeriodNote, rate, TrendCharts, won, channelName,
  type Comparison, type MetricDef, type Period, type Trends } from '../analytics/charts';
import { can, send, type ConsoleSession } from './model';
import { Badge, Choice, ConsoleForm, Input, TextArea } from './ui';
import { ScrollArea } from '../components/system';

// Platform analytics center. Every number comes from /admin/console/analytics; nothing is computed from demo data.
const SECTION_LABELS:Record<string,string>={growth:'성장',retention:'재참여',business:'사업자 재진행',segments:'카테고리·지역',content:'콘텐츠',
 stamps:'스탬프',rewards:'리워드',costs:'비용·예산',operations:'운영 처리',quality:'데이터 정합성'};
const presets:Record<string,string>={'30d':'최근 30일','7d':'최근 7일',this_month:'이번 달',last_month:'지난달',this_week:'이번 주',last_week:'지난주','3m':'최근 3개월',all:'전체 기간'};
type Rates=Record<string,number|null>;
interface Segment {name:string;campaigns:number;quota:number;valid:number;approved:number;rates:Rates}
interface Data {
 section:string;metricVersion:string;dataAsOf:string;period:Period;notes:string[];canCost:boolean;canExport:boolean;metrics?:MetricDef[];
 growth?:{current:Record<string,number>;previous:Record<string,number>|null;comparison:Record<string,Comparison>|null;labels:Record<string,string>;trends:Trends;note:string};
 retention?:{cohorts:{month:string;size:number;after:({month:string;returned:number;rate:number|null;partial:boolean}|null)[]}[];note:string};
 business?:{organizations:{id:string;name:string;campaigns:number;completed:number;rerun:boolean;eligible:boolean;last:string}[];eligible:number;rerun:number;rate:number|null;note:string};
 segments?:{campaigns:number;byCategory:Segment[];byRegion:Segment[];byKind:Segment[];note:string};
 content?:{approvedReviews:number;approvedUrls:number;byChannel:{channel:string;reviews:number;urls:number}[];decisions:Record<string,number>;
  firstPassRate:number|null;averageRevisions:number|null;submissionToApprovalHours:number|null;note:string};
 stamps?:{period:Record<string,number>;previous:Record<string,number>|null;all:Record<string,number>;outstanding:number;holders:number;
  monthly:(Record<string,number>&{month:string})[];labels:Record<string,string>;note:string;
  potentialCost?:{perStamp:number|null;basedOn:number;estimate:number|null;label:string}};
 rewards?:{items:{id:string;name:string;requested:number;fulfilled:number;cancelled:number;rejected:number;stamps:number;unitCost?:number;missingCost?:number}[];
  stock:{id:string;name:string;stock:number;active:boolean}[];pending:number;oldestPending:string|null;fulfilmentHours:number|null;totals:Record<string,number>};
 costs?:{monthly:{month:string;budget:number|null;redemptionCost:number;redemptionsWithoutCost:number;operational:Record<string,number>;unattributed:number;
  estimated:number;actual:number;usage:number|null;partial:boolean}[];
  records:{id:string;month:string;category:string;payer:string;basis:string;amount:number;memo:string;created_by:string;reward_item_id:string|null}[];
  budgets:{month:string;amount:number;version:number}[];note:string};
 operations?:{moderation:{decisions:number;averageHours:number|null;waiting:number;oldestWaitingHours:number|null};
  selection:{campaigns:number;averageHoursAfterRecruitEnd:number|null};support:{openReviewerCases:number;oldestCaseHours:number|null;openBusinessInquiries:number};
  disputes:{open:number;averageResolutionHours:number|null};redemptions:{waiting:number;oldestHours:number|null};note:string};
 quality?:{checkedAt:string;checks:{id:string;label:string;severity:'error'|'warn'|'info';count:number;samples:{id:string;detail:string;link:string}[]}[];notes:string[]};
}
const kinds:Record<string,string>={visit:'방문형',delivery:'배송형',editorial:'기자단'};
const costCategory:Record<string,string>={product:'상품',shipping:'배송',packaging:'포장',other:'기타'};
const payers:Record<string,string>={stampy:'STAMPEE',brand:'브랜드',partner:'제휴사'};

function Table({caption,head,rows}:{caption:string;head:string[];rows:(string|number)[][]}){
 if(!rows.length)return <p className="an-empty">표시할 기록이 없어요.</p>;
 return <ScrollArea className="an-scroll"><table className="an-table"><caption>{caption}</caption>
   <thead><tr>{head.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
   <tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=>j===0?<th scope="row" key={j}>{c}</th>:<td key={j}>{c}</td>)}</tr>)}</tbody></table></ScrollArea>;
}
function SegmentTable({title,rows,name=(v:string)=>v}:{title:string;rows:Segment[];name?:(v:string)=>string}){
 return <Table caption={title} head={['구분','캠페인','모집 목표','유효 신청','모집 경쟁률','모집 충족률','체험 완료율','선정자 대비 승인 완료율','마감 준수율']}
   rows={rows.map(s=>[name(s.name),s.campaigns,s.quota,s.valid,rate(s.rates.competition,'ratio'),rate(s.rates.fill_rate),rate(s.rates.experience_rate),rate(s.rates.mission_completion),rate(s.rates.on_time_rate)])}/>;
}

function Section({d,session,refresh}:{d:Data;session:ConsoleSession;refresh:()=>void}){
 if(d.growth){const g=d.growth;return <>
   <Table caption="기간 합계와 이전 기간 비교" head={['항목','이번 기간','이전 기간','변화']}
     rows={Object.entries(g.labels).map(([k,l])=>[l,count(g.current[k]),g.previous?count(g.previous[k]):'-',delta(g.comparison?.[k])])}/>
   <TrendCharts trends={g.trends}/><p className="ac-note">{g.note}</p></>;}
 if(d.retention){const r=d.retention;return <>
   <Table caption="첫 신청 월 기준 리뷰어 묶음" head={['첫 신청 월','인원','+1개월','+2개월','+3개월']}
     rows={r.cohorts.map(c=>[c.month,c.size,...c.after.map(a=>a?rate(a.rate)+' ('+a.returned+'명)'+(a.partial?' · 진행 중':''):'아직 안 됨')])}/>
   <p className="ac-note">{r.note}</p></>;}
 if(d.business){const b=d.business;return <>
   <dl className="an-counts"><div><dt>판정 대상 조직</dt><dd>{b.eligible}</dd></div><div><dt>재진행 조직</dt><dd>{b.rerun}</dd></div>
     <div><dt>재진행률</dt><dd>{rate(b.rate)}</dd></div></dl>
   <Table caption="조직별 캠페인" head={['조직','공개 캠페인','완료','재진행','최근 모집 시작']}
     rows={b.organizations.map(o=>[o.name,o.campaigns,o.completed,o.rerun?'예':o.eligible?'아니오':'판정 전',new Date(o.last).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})])}/>
   <p className="ac-note">{b.note}</p></>;}
 if(d.segments){const s=d.segments;return <>
   <p className="ac-note">{s.note} 대상 캠페인 {s.campaigns}개.</p>
   <SegmentTable title="카테고리별" rows={s.byCategory} name={v=>categories[v as keyof typeof categories]??v}/><SegmentTable title="지역별" rows={s.byRegion}/><SegmentTable title="유형별" rows={s.byKind} name={v=>kinds[v]??v}/></>;}
 if(d.content){const c=d.content;return <>
   <dl className="an-counts"><div><dt>승인 리뷰</dt><dd>{c.approvedReviews}</dd></div><div><dt>승인 URL</dt><dd>{c.approvedUrls}</dd></div>
     <div><dt>첫 제출 승인 비율</dt><dd>{rate(c.firstPassRate)}</dd></div><div><dt>평균 제출 버전</dt><dd>{c.averageRevisions==null?'계산 불가':c.averageRevisions.toFixed(1)}</dd></div>
     <div><dt>1차 제출 → 승인</dt><dd>{hours(c.submissionToApprovalHours)}</dd></div>
     <div><dt>승인 결정</dt><dd>{c.decisions.approved}</dd></div><div><dt>보완 요청</dt><dd>{c.decisions.changes}</dd></div><div><dt>반려</dt><dd>{c.decisions.rejected}</dd></div></dl>
   <Bars caption="채널별 승인 URL" items={c.byChannel.map(x=>({label:channelName(x.channel),value:x.urls,note:'리뷰 '+x.reviews}))}/>
   <p className="ac-note">{c.note}</p></>;}
 if(d.stamps){const s=d.stamps;const keys=Object.keys(s.all);return <>
   <dl className="an-counts"><div><dt>미사용 스탬프 합계</dt><dd>{count(s.outstanding)}</dd></div><div><dt>잔액 보유 계정</dt><dd>{s.holders}</dd></div>
     {s.potentialCost&&<div><dt>{s.potentialCost.label}</dt><dd>{won(s.potentialCost.estimate)}</dd></div>}</dl>
   {s.potentialCost&&<p className="ac-note">스탬프 1개당 {won(s.potentialCost.perStamp)} · 단가가 기록된 교환 {s.potentialCost.basedOn}건 기준 추정이에요.</p>}
   <Table caption="이번 기간 원장 구분별 합계" head={['구분','이번 기간','이전 기간','전체']}
     rows={keys.map(k=>[s.labels[k],s.period[k],s.previous?s.previous[k]:'-',s.all[k]])}/>
   <TrendCharts trends={{unit:'month',series:[{id:'earn',label:'적립',suffix:'개',points:s.monthly.map(m=>({bucket:m.month,value:m.earn}))},
     {id:'spend',label:'사용',suffix:'개',points:s.monthly.map(m=>({bucket:m.month,value:-m.spend}))},
     {id:'refund',label:'환급',suffix:'개',points:s.monthly.map(m=>({bucket:m.month,value:m.refund}))}]}}/>
   <p className="ac-note">{s.note}</p></>;}
 if(d.rewards){const r=d.rewards;return <>
   <dl className="an-counts"><div><dt>교환 요청</dt><dd>{r.totals.requests}</dd></div><div><dt>지급 완료</dt><dd>{r.totals.fulfilled}</dd></div>
     <div><dt>취소</dt><dd>{r.totals.cancelled}</dd></div><div><dt>반려</dt><dd>{r.totals.rejected}</dd></div>
     <div><dt>지급 대기(현재)</dt><dd>{r.pending}</dd></div><div><dt>요청 → 지급 평균</dt><dd>{hours(r.fulfilmentHours)}</dd></div></dl>
   <Table caption="상품별 교환(요청 시각 기준)" head={['상품','요청','지급','취소','반려','사용 스탬프',...(d.canCost?['교환 원가','단가 미등록']:[])]}
     rows={r.items.map(i=>[i.name,i.requested,i.fulfilled,i.cancelled,i.rejected,i.stamps,...(d.canCost?[won(i.unitCost),i.missingCost??0]:[])])}/>
   <Table caption="현재 재고" head={['상품','재고','판매 중']} rows={r.stock.map(i=>[i.name,i.stock,i.active?'예':'아니오'])}/></>;}
 if(d.costs){const c=d.costs;const editable=can(session,'cost.manage');return <>
   <Table caption="최근 6개월 예산과 비용(원)" head={['월','예산','리워드 교환 원가','STAMPEE 운영 비용','미배분','추정 포함','합계','예산 사용률']}
     rows={c.monthly.map(m=>[m.month+(m.partial?' (진행 중)':''),m.budget==null?'미설정':won(m.budget),won(m.redemptionCost)+(m.redemptionsWithoutCost?` · 단가 없음 ${m.redemptionsWithoutCost}건`:''),
       won(m.operational.stampy),won(m.unattributed),won(m.estimated),won(m.actual),m.budget==null?'-':(m.actual>=m.budget?'소진 · ':'')+rate(m.usage)])}/>
   <p className="ac-note">{c.note} 브랜드·제휴사 부담 비용은 STAMPEE 합계에 넣지 않아요.</p>
   {editable&&<div className="an-two">
     <ConsoleForm button="비용 기록 추가" idempotent onDone={refresh} run={f=>send('/admin/console/costs',{month:f.get('month'),category:f.get('category'),
       payer:f.get('payer'),basis:f.get('basis'),amount:Number(f.get('amount')),rewardItemId:f.get('rewardItemId')||undefined,memo:f.get('memo'),idempotencyKey:f.get('key')})}>
       <Input label="월(YYYY-MM)" name="month" required/><Choice label="항목" name="category" options={costCategory}/>
       <Choice label="부담 주체" name="payer" options={payers}/><Choice label="구분" name="basis" options={{actual:'실제',estimated:'추정'}}/>
       <Input label="금액(원, 정정은 음수)" name="amount" type="number" required/><Input label="리워드 상품 ID(직접 배분할 때)" name="rewardItemId"/>
       <Input label="메모" name="memo"/>
     </ConsoleForm>
     <ConsoleForm button="월 예산 저장" onDone={refresh} run={f=>{const month=String(f.get('month'));
       return send('/admin/console/budgets/'+month,{amount:Number(f.get('amount')),reason:f.get('reason'),version:c.budgets.find(b=>b.month===month)?.version??0},'PATCH');}}>
       <Input label="월(YYYY-MM)" name="month" required/><Input label="예산(원)" name="amount" type="number" required min={0}/><TextArea label="변경 사유" name="reason" required/>
     </ConsoleForm></div>}
   <Table caption="최근 비용 기록(수정·삭제 불가)" head={['월','항목','부담','구분','금액','상품','메모','등록']}
     rows={c.records.slice(0,50).map(r=>[r.month,costCategory[r.category],payers[r.payer],r.basis==='actual'?'실제':'추정',won(r.amount),r.reward_item_id??'미배분',r.memo,r.created_by])}/></>;}
 if(d.operations){const o=d.operations;return <>
   <Table caption="현재 처리 상태" head={['항목','값']} rows={[
     ['리뷰 검수 평균',hours(o.moderation.averageHours)],['검수 대기',o.moderation.waiting+'건'],['가장 오래 기다린 검수',hours(o.moderation.oldestWaitingHours)],
     ['모집 마감 → 첫 선정 처리 평균',hours(o.selection.averageHoursAfterRecruitEnd)],['답변 전 리뷰어 문의',o.support.openReviewerCases+'건'],
     ['가장 오래된 리뷰어 문의',hours(o.support.oldestCaseHours)],['답변 전 사업자 문의',o.support.openBusinessInquiries+'건'],
     ['진행 중 분쟁',o.disputes.open+'건'],['분쟁 종결 평균',hours(o.disputes.averageResolutionHours)],
     ['지급 대기 리워드',o.redemptions.waiting+'건'],['가장 오래된 지급 대기',hours(o.redemptions.oldestHours)]]}/>
   <p className="ac-note">{o.note}</p></>;}
 if(d.quality){const q=d.quality;return <>
   <ul className="ac-rows">{q.checks.map(c=><li key={c.id}><div>
     <p><span className="an-severity" data-level={c.severity}>{c.severity==='error'?'오류':c.severity==='warn'?'주의':'참고'}</span> {c.label} · <strong>{c.count}건</strong></p>
     {c.samples.length>0&&<details><summary>예시 {c.samples.length}건</summary><ul className="an-notes">{c.samples.map(s=><li key={s.id}>
       <Link to={s.link}>{s.detail||s.id}</Link></li>)}</ul></details>}</div></li>)}</ul>
   <Notes items={q.notes}/></>;}
 return null;
}

interface ReportRow {id:string;kind:string;kindLabel:string;organization:string;title:string;metric_version:string;data_as_of:string;created_at:string;
 pdf_status:string|null;failed_renders:number;pdf_downloads:number;csv_downloads:number}
// Business report history (metadata only; the snapshot contents stay with the business).
function ReportHistory({revision}:{revision:number}){
 const state=useBusinessData<{items:ReportRow[]}>('/admin/console/reports',revision);
 const kst=(v:string)=>new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
 return <Panel title="사업자 결과 보고서 이력"><DataState state={state}>{d=>d.items.length?<ScrollArea className="an-scroll"><table className="an-table">
   <caption>최근 100건. 보고서 내용은 사업자만 열 수 있고 여기에는 생성·다운로드 기록만 보여요.</caption>
   <thead><tr><th scope="col">보고서</th><th scope="col">사업자</th><th scope="col">생성</th><th scope="col">PDF</th><th scope="col">다운로드(PDF·CSV)</th></tr></thead>
   <tbody>{d.items.map(r=><tr key={r.id}><td>{r.title}<br/><small className="ac-note">{r.kindLabel} · {r.metric_version}</small></td><td>{r.organization}</td>
     <td>{kst(r.created_at)}</td><td>{r.pdf_status==='ready'?'생성됨':r.pdf_status==='failed'?'실패':'미생성'}{r.failed_renders>0&&' · 실패 '+r.failed_renders+'회'}</td>
     <td>{r.pdf_downloads} · {r.csv_downloads}</td></tr>)}</tbody></table></ScrollArea>:<p className="an-empty">아직 만든 보고서가 없어요.</p>}</DataState></Panel>;
}

export default function Analytics({query,revision,refresh,session}:{query:URLSearchParams;revision:number;refresh:()=>void;session:ConsoleSession}){
 const section=query.get('section')??'growth', period=query.get('period')??'30d';
 const visible=[...Object.keys(SECTION_LABELS).filter(s=>s!=='costs'||can(session,'cost.read')),...(can(session,'report.read')?['reports']:[])];
 const reports=section==='reports';
 const state=useBusinessData<Data>(reports?'':'/admin/console/analytics?section='+section+'&period='+period,revision);
 const [message,setMessage]=useState('');
 const go=(next:Record<string,string>)=>{const q=new URLSearchParams(query);for(const [k,v] of Object.entries(next))q.set(k,v);navigate('/admin/analytics?'+q);};
 async function exportCsv(){
   setMessage('');
   try{const f=await send<{filename:string;csv:string;rows:number}>('/admin/console/analytics/export?section='+section+'&period='+period,undefined,'GET');saveCsv(f);setMessage(f.rows+'행을 내려받았어요.');}
   catch(e){setMessage(e instanceof LocalError?e.message:'내보내기에 실패했어요.');}
 }
 return <>
  <h1 className="h1">분석 센터</h1>
  <nav className="ac-seg" aria-label="분석 영역">{visible.map(s=><Link key={s} to={'/admin/analytics?section='+s+'&period='+period} aria-current={s===section?'true':undefined}>{SECTION_LABELS[s]??'보고서 이력'}</Link>)}</nav>
  {reports?<ReportHistory revision={revision}/>:<>
  {!reports&&<div className="an-filters"><label>기간<select value={period} onChange={e=>go({period:e.target.value})}>
    {Object.entries(presets).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    {can(session,'analytics.export')&&<button type="button" className="btn btn-sm" onClick={exportCsv}>이 화면 CSV</button>}
    {message&&<span role="status" className="ac-note">{message}</span>}</div>}
  <DataState state={state} retry={refresh}>{d=><>
   <PeriodNote period={d.period}/>
   <Panel title={SECTION_LABELS[d.section]} actions={d.section==='quality'?<Badge tone="info">자동 수정 없음</Badge>:undefined}><Section d={d} session={session} refresh={refresh}/></Panel>
   <Notes items={[...d.notes,'지표 기준 버전 '+d.metricVersion+' · 집계 시각 '+new Date(d.dataAsOf).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})]}/>
  </>}</DataState></>}
 </>;
}
