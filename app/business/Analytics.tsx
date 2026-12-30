import { useState } from 'react';
import { Link, navigate } from '../router';
import { api, LocalError } from '../phase02/model';
import { ConsoleForm, Choice, Input } from '../admin/ui';
import { Bars, ChannelTable, count, hours, MetricTiles, Notes, Panel, PeriodNote, rate, TrendCharts, won, channelName,
  type ChannelRow, type Comparison, type MetricDef, type Period, type Trends } from '../analytics/charts';
import { DataState, saveCsv, useBusinessData } from './model';
import { ScrollArea } from '../components/system';

// Business campaign analytics. Data comes only from /business/analytics* on the development server; a failed
// request shows the error and never falls back to demo numbers.

type Rates=Record<string,number|null>;
interface CampaignRow {id:string;title:string;state:string;kind:string;brand:string;venue:string;quota:number;recruit_start:string;review_due:string;rates:Rates;counts:Record<string,number>}
interface Dashboard {
 metricVersion:string;dataAsOf:string;period:Period;cohort:'recruit'|'ended';metrics:MetricDef[];
 filters:{brands:{id:string;name:string}[];venues:{id:string;name:string}[];categories:string[];kinds:string[]};
 summary:{campaigns:number;counts:Record<string,number>;rates:Rates;simple:Record<string,{value:number|null;campaigns:number}>;durations:Durations};
 previous:null|{campaigns:number;rates:Rates};comparison:null|{rates:Record<string,Comparison>;counts:Record<string,Comparison>};
 events:{current:Record<string,number>;previous:Record<string,number>|null};
 funnel:{id:string;label:string;value:number}[];channels:ChannelRow[];trends:Trends;campaigns:CampaignRow[];notes:string[];
}
interface Durations {selectionToExperienceHours:number|null;experienceToSubmissionHours:number|null;submissionToApprovalHours:number|null}
interface CampaignAnalytics {
 metricVersion:string;dataAsOf:string;partial:boolean;metrics:MetricDef[];campaign:CampaignRow&{recruit_end:string;experience_end:string};
 counts:Record<string,number>;rates:Rates;durations:Durations;funnel:{id:string;label:string;value:number}[];channels:ChannelRow[];trends:Trends;
 contents:{items:{channel:string;url:string;primary:boolean;approved_at:string}[];total:number;usageNotice:string};
 previousCampaign:null|{id:string;title:string;recruit_start:string;rates:Rates;comparison:Record<string,Comparison>};
 costs:{records:{id:string;category:string;basis:string;amount:number;memo:string;created_at:string}[];total:number;byCategory:Record<string,number>;
  hasEstimate:boolean;perApprovedPerson:number|null;perApprovedContent:number|null;notice:string};
 recommendations:Recommendation[];recommendationVersion:string;
 notes:string[];
}
interface Recommendation {id:string;level:'warn'|'good'|'info';title:string;reason:string;evidence:{label:string;value:string}[];action?:{type:'clone';quota:number;label:string}}
interface ReportFile {id:string;kind:string;kindLabel:string;title:string;campaignIds:string[];metricVersion:string;dataAsOf:string;createdAt:string;pdfStatus:'ready'|'failed'|null;downloads:number}
const kinds:Record<string,string>={visit:'방문형',delivery:'배송형',editorial:'기자단'};
const presets:Record<string,string>={'30d':'최근 30일','7d':'최근 7일',this_month:'이번 달',last_month:'지난달',this_week:'이번 주',last_week:'지난주','3m':'최근 3개월',all:'전체 기간',custom:'직접 선택'};
const costCategories:Record<string,string>={product:'제공 상품·메뉴',operation:'운영',other:'기타'};
const date=(v:string)=>new Date(v).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'});

function useExport(){
 const [message,setMessage]=useState('');
 async function run(path:string){
   setMessage('');
   try{const file=await api<{filename:string;csv:string;rows:number}>(path);saveCsv(file);setMessage(file.rows+'행을 내려받았어요.');}
   catch(e){setMessage(e instanceof LocalError?e.message:'내보내기에 실패했어요.');}
 }
 return {message,run};
}
// Binary download (PDF/CSV report files). Errors come back as JSON and are shown, never replaced by a local file.
async function download(path:string){
 const response=await fetch('/api/v1'+path);
 if(!response.ok){const p=await response.json().catch(()=>null);throw new LocalError(response.status,p?.error?.message??'내려받지 못했어요.',{});}
 const name=decodeURIComponent((response.headers.get('content-disposition')??'').split("''")[1]??'stampee-report');
 const url=URL.createObjectURL(await response.blob());
 const link=document.createElement('a');link.href=url;link.download=name;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const levelText={warn:'주의',good:'좋음',info:'참고'};
function Recommendations({id,items,version}:{id:string;items:Recommendation[];version:string}){
 return <Panel title="다음 캠페인을 위한 제안">
   <p className="an-period">이 캠페인의 기록만으로 계산한 규칙 기반 제안이에요. 리뷰 내용의 긍정·부정이나 평점은 기준으로 쓰지 않아요. 자동으로 적용되지 않아요.</p>
   <ul className="an-recs">{items.map(r=><li key={r.id}>
     <p><span className="an-severity" data-level={r.level}>{levelText[r.level]}</span> <strong>{r.title}</strong></p>
     <p>{r.reason}</p>
     <p className="an-period">근거: {r.evidence.map(e=>e.label+' '+e.value).join(' · ')}</p>
     {r.action&&<Link to={'/business/campaigns/'+id+'?tab=clone&quota='+r.action.quota}>{r.action.label}</Link>}
   </li>)}</ul>
   <p className="an-period">제안 규칙 버전 {version}</p>
 </Panel>;
}
// Saved report snapshots. Each report keeps the numbers from the moment it was made.
export function ReportFiles({campaignId,create,revision=0}:{campaignId?:string;create?:{label:string;body:Record<string,unknown>}[];revision?:number}){
 const [tick,setTick]=useState(0);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState('');
 const state=useBusinessData<{items:ReportFile[];limits:{generate:{count:number;minutes:number};download:{count:number;minutes:number}}}>(
   '/business/report-files'+(campaignId?'?campaign_id='+campaignId:''),revision+tick);
 async function run(key:string,task:()=>Promise<string>){
   setBusy(key);setMessage('');
   try{setMessage(await task());}catch(e){setMessage(e instanceof LocalError?e.message:'처리하지 못했어요.');}
   finally{setBusy('');setTick(t=>t+1);}
 }
 return <Panel title="결과 보고서" actions={create&&<div className="an-actions">{create.map(c=><button key={c.label} type="button" disabled={!!busy}
     onClick={()=>run(c.label,async()=>{const r=await api<ReportFile>('/business/report-files',c.body);return r.title+'을(를) 만들었어요.';})}>{c.label}</button>)}</div>}>
   <p className="an-period">보고서는 만든 시각의 수치를 그대로 저장해요. 공개 링크는 없고, 같은 사업자 계정에서만 열 수 있어요.</p>
   {message&&<p role="status" className="an-period">{message}</p>}
   <DataState state={state}>{d=>d.items.length?<ScrollArea className="an-scroll"><table className="an-table"><caption>최근 보고서 {d.items.length}개 · 내려받기는 {d.limits.download.minutes}분에 {d.limits.download.count}번까지</caption>
     <thead><tr><th scope="col">보고서</th><th scope="col">데이터 기준</th><th scope="col">내려받기</th></tr></thead>
     <tbody>{d.items.map(r=><tr key={r.id}><td>{r.title}<br/><small className="an-period">{r.kindLabel} · {r.metricVersion}</small></td>
       <td>{new Date(r.dataAsOf).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</td>
       <td><div className="an-actions">
         <button type="button" disabled={!!busy} onClick={()=>run(r.id+'pdf',async()=>{await download('/business/report-files/'+r.id+'/pdf');return 'PDF를 내려받았어요.';})}>
           {busy===r.id+'pdf'?'PDF 만드는 중…':'PDF'}</button>
         <button type="button" disabled={!!busy} onClick={()=>run(r.id+'csv',async()=>{await download('/business/report-files/'+r.id+'/csv');return 'CSV를 내려받았어요.';})}>CSV</button>
       </div></td></tr>)}</tbody></table></ScrollArea>:<p className="an-empty">아직 만든 보고서가 없어요.</p>}</DataState>
 </Panel>;
}
function Durations({d}:{d:Durations}){
 return <dl className="an-counts">
   <div><dt>선정 → 체험 완료</dt><dd>{hours(d.selectionToExperienceHours)}</dd></div>
   <div><dt>체험 완료 → 1차 제출</dt><dd>{hours(d.experienceToSubmissionHours)}</dd></div>
   <div><dt>1차 제출 → 승인</dt><dd>{hours(d.submissionToApprovalHours)}</dd></div>
 </dl>;
}
const COUNT_VIEW:[string,string][]=[['valid','유효 신청'],['selected','선정'],['selection_cancelled','선정 취소'],['excepted','활동 예외'],['experienced','체험 완료'],
 ['delayed','체험 지연'],['no_show','노쇼'],['submitted','리뷰 제출'],['not_submitted','리뷰 미제출'],['pending','검수 대기'],['in_changes','보완 중'],
 ['resubmitted','재제출 인원'],['approved','승인 완료'],['approved_contents','승인 콘텐츠 URL'],['rejected','반려']];
function Counts({counts}:{counts:Record<string,number>}){
 return <dl className="an-counts">{COUNT_VIEW.map(([k,l])=><div key={k}><dt>{l}</dt><dd>{count(counts[k])}</dd></div>)}</dl>;
}

export function BusinessAnalytics({query}:{query:URLSearchParams}){
 const params=new URLSearchParams(query);
 if(!params.get('period'))params.set('period','30d');
 const compareIds=params.get('compare');params.delete('compare');
 const state=useBusinessData<Dashboard>('/business/analytics?'+params);
 const [picked,setPicked]=useState<string[]>([]);
 const exporter=useExport();
 function set(next:Record<string,string>){
   const q=new URLSearchParams(query);
   for(const [k,v] of Object.entries(next)){if(v)q.set(k,v);else q.delete(k);}
   navigate('/business/analytics?'+q);
 }
 return <>
   <div className="biz-page-heading"><div><h1>성과 분석</h1><p>모집부터 리뷰 승인까지 캠페인 진행 결과를 기간별로 확인하세요.</p></div></div>
   <form className="an-filters" key={query.toString()} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);
     set(Object.fromEntries([...f].map(([k,v])=>[k,String(v)])));}}>
     <label>기간<select name="period" defaultValue={params.get('period')!}>{Object.entries(presets).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     <label>시작일(직접 선택)<input type="date" name="from" defaultValue={params.get('from')??''}/></label>
     <label>종료일(직접 선택)<input type="date" name="to" defaultValue={params.get('to')??''}/></label>
     <label>집계 대상<select name="cohort" defaultValue={params.get('cohort')??'recruit'}>
       <option value="recruit">기간에 모집을 시작한 캠페인</option><option value="ended">기간에 리뷰가 마감된 캠페인</option></select></label>
     <label>유형<select name="kind" defaultValue={params.get('kind')??''}><option value="">전체</option>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     <button type="submit">적용</button>
   </form>
   <DataState state={state}>{d=><>
     <PeriodNote period={d.period}/>
     <Panel title={`요약 · 캠페인 ${d.summary.campaigns}개`} actions={<div className="an-actions">
       <button type="button" onClick={()=>exporter.run('/business/analytics/export?dataset=campaigns&'+params)}>캠페인별 CSV</button>
       <button type="button" onClick={()=>exporter.run('/business/analytics/export?dataset=channels&'+params)}>채널별 CSV</button>
       {exporter.message&&<span role="status">{exporter.message}</span>}</div>}>
       {d.summary.campaigns?<>
         <MetricTiles metrics={d.metrics} rates={d.summary.rates} comparison={d.comparison?.rates} simple={d.summary.simple}/>
         <p className="an-period">여러 캠페인 합계는 가중 평균(분자 합 ÷ 분모 합)이에요. 단순 평균은 캠페인별 비율의 평균이에요.
           {d.previous&&<> 이전 기간 캠페인 {d.previous.campaigns}개와 비교했어요.</>}</p>
       </>:<p className="an-empty">이 기간·조건에 해당하는 캠페인이 없어요. 비율은 계산하지 않았어요.</p>}
     </Panel>
     <div className="an-two">
       <Panel title="진행 단계별 인원"><Bars caption="유효 신청에서 승인 완료까지(명)" items={d.funnel.map(s=>({label:s.label,value:s.value}))}/></Panel>
       <Panel title="인원 상세"><Counts counts={d.summary.counts}/><h3 className="an-period">평균 소요 시간</h3><Durations d={d.summary.durations}/></Panel>
     </div>
     <Panel title="기간 중 일어난 일"><p className="an-period">캠페인과 관계없이 이 기간에 기록된 시각 기준으로 셌어요.
       {d.events.previous&&<> 이전 기간: 신청 {d.events.previous.applications}, 승인 {d.events.previous.approvals}건.</>}</p>
       <TrendCharts trends={d.trends}/></Panel>
     <Panel title="채널별"><ChannelTable rows={d.channels}/></Panel>
     <Panel title="캠페인별" actions={<button type="button" disabled={picked.length<2} onClick={()=>set({compare:picked.join(',')})}>선택한 캠페인 비교 ({picked.length}/5)</button>}>
       {d.campaigns.length?<ScrollArea className="an-scroll"><table className="an-table"><caption>비교할 캠페인을 2~5개 고르세요.</caption>
         <thead><tr><th scope="col">캠페인</th><th scope="col">비교</th><th scope="col">모집 시작</th><th scope="col">모집 충족률</th><th scope="col">체험 완료율</th>
           <th scope="col">리뷰 제출율</th><th scope="col">선정자 대비 승인 완료율</th><th scope="col">마감 준수율</th></tr></thead>
         <tbody>{d.campaigns.map(c=><tr key={c.id}><td><Link to={'/business/campaigns/'+c.id+'?tab=report'}>{c.title}</Link></td>
           <td><input type="checkbox" aria-label={c.title+' 비교에 추가'} checked={picked.includes(c.id)} disabled={!picked.includes(c.id)&&picked.length>=5}
             onChange={e=>setPicked(p=>e.target.checked?[...p,c.id]:p.filter(x=>x!==c.id))}/></td>
           <td>{date(c.recruit_start)}</td><td>{rate(c.rates.fill_rate)}</td><td>{rate(c.rates.experience_rate)}</td><td>{rate(c.rates.submission_rate)}</td>
           <td>{rate(c.rates.mission_completion)}</td><td>{rate(c.rates.on_time_rate)}</td></tr>)}</tbody></table></ScrollArea>:<p className="an-empty">캠페인이 없어요.</p>}
     </Panel>
     {compareIds&&<CompareView ids={compareIds}/>}
     <ReportFiles create={[{label:'이 기간 보고서 만들기',body:{kind:'period',period:params.get('period'),from:params.get('from'),to:params.get('to'),cohort:params.get('cohort')}},
       ...(compareIds?[{label:'비교 보고서 만들기',body:{kind:'comparison',campaignIds:compareIds.split(',')}}]:[])]}/>
     <Notes items={[...d.notes,'지표 기준 버전 '+d.metricVersion+' · 집계 시각 '+new Date(d.dataAsOf).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})]}/>
   </>}</DataState>
 </>;
}

function CompareView({ids}:{ids:string}){
 const state=useBusinessData<{metrics:MetricDef[];campaigns:(CampaignRow&{durations:Durations})[];weighted:Rates;simple:Record<string,{value:number|null;campaigns:number}>}>('/business/analytics/compare?ids='+ids);
 return <Panel title="캠페인 비교"><DataState state={state}>{d=><ScrollArea className="an-scroll"><table className="an-table">
   <caption>같은 지표 기준으로 계산했어요. 캠페인마다 모집 인원과 유형이 다를 수 있어요.</caption>
   <thead><tr><th scope="col">지표</th>{d.campaigns.map(c=><th scope="col" key={c.id}>{c.title}</th>)}<th scope="col">가중 평균</th><th scope="col">단순 평균</th></tr></thead>
   <tbody>{d.metrics.map(m=><tr key={m.id}><th scope="row">{m.name}</th>{d.campaigns.map(c=><td key={c.id}>{rate(c.rates[m.id],m.unit)}</td>)}
     <td>{rate(d.weighted[m.id],m.unit)}</td><td>{rate(d.simple[m.id]?.value,m.unit)}</td></tr>)}
     <tr><th scope="row">승인 콘텐츠 URL</th>{d.campaigns.map(c=><td key={c.id}>{c.counts.approved_contents}</td>)}<td/><td/></tr>
     <tr><th scope="row">1차 제출 → 승인</th>{d.campaigns.map(c=><td key={c.id}>{hours(c.durations.submissionToApprovalHours)}</td>)}<td/><td/></tr>
   </tbody></table></ScrollArea>}</DataState></Panel>;
}

// Campaign detail analytics, shown in the campaign's "보고서" tab above the existing report.
export function CampaignAnalyticsView({id,revision,refresh}:{id:string;revision:number;refresh:()=>void}){
 const state=useBusinessData<CampaignAnalytics>('/business/analytics/campaigns/'+id,revision);
 const exporter=useExport();
 return <DataState state={state} retry={refresh}>{d=><>
   <Panel title="캠페인 성과">
     <p className="an-period">{date(d.campaign.recruit_start)} 모집 시작 · 리뷰 마감 {date(d.campaign.review_due)}{d.partial&&<strong> · 진행 중인 캠페인이라 수치가 바뀔 수 있어요</strong>}</p>
     <MetricTiles metrics={d.metrics} rates={d.rates} comparison={d.previousCampaign?.comparison}/>
     {d.previousCampaign?<p className="an-period">이전 캠페인 <Link to={'/business/campaigns/'+d.previousCampaign.id+'?tab=report'}>{d.previousCampaign.title}</Link>({date(d.previousCampaign.recruit_start)} 모집 시작)과 비교했어요.</p>
       :<p className="an-period">비교할 이전 캠페인(같은 브랜드·매장)이 없어요.</p>}
   </Panel>
   <div className="an-two">
     <Panel title="진행 단계별 인원"><Bars caption="유효 신청에서 승인 완료까지(명)" items={d.funnel.map(s=>({label:s.label,value:s.value}))}/></Panel>
     <Panel title="인원 상세"><Counts counts={d.counts}/><h3 className="an-period">평균 소요 시간</h3><Durations d={d.durations}/></Panel>
   </div>
   <Panel title="일정별 추이"><TrendCharts trends={d.trends}/></Panel>
   <Panel title="채널별"><ChannelTable rows={d.channels}/></Panel>
   <Panel title={`승인 콘텐츠 ${d.contents.total}건`} actions={<div className="an-actions">
     <button type="button" disabled={!d.contents.total} onClick={()=>exporter.run('/business/analytics/export?dataset=contents&campaign_id='+id)}>콘텐츠 CSV</button>
     {exporter.message&&<span role="status">{exporter.message}</span>}</div>}>
     <p className="an-period">{d.contents.usageNotice}</p>
     {d.contents.items.length?<ul className="an-notes">{d.contents.items.map((c,i)=><li key={i}>
       <a href={c.url} target="_blank" rel="noopener noreferrer">{channelName(c.channel)} · {c.primary?'대표':'추가'} URL</a> · 승인 {date(c.approved_at)}</li>)}</ul>
       :<p className="an-empty">아직 승인된 콘텐츠가 없어요.</p>}
   </Panel>
   <Panel title="입력한 비용">
     <p className="an-period">{d.costs.notice}</p>
     <dl className="an-counts">
       <div><dt>합계</dt><dd>{won(d.costs.total)}</dd></div>
       {Object.entries(costCategories).map(([k,v])=><div key={k}><dt>{v}</dt><dd>{won(d.costs.byCategory[k])}</dd></div>)}
       <div><dt>승인 완료 1명당</dt><dd>{won(d.costs.perApprovedPerson)}</dd></div>
       <div><dt>승인 콘텐츠 URL 1건당</dt><dd>{won(d.costs.perApprovedContent)}</dd></div>
     </dl>
     {d.costs.hasEstimate&&<p className="an-period">추정 금액이 포함돼 있어요.</p>}
     {d.costs.records.length>0&&<details><summary>입력 기록 {d.costs.records.length}건</summary><ul className="an-notes">{d.costs.records.map(r=>
       <li key={r.id}>{date(r.created_at)} · {costCategories[r.category]} · {r.basis==='actual'?'실제':'추정'} · {won(r.amount)}{r.memo&&' · '+r.memo}</li>)}</ul></details>}
     <ConsoleForm button="비용 기록 추가" idempotent onDone={refresh} run={f=>api('/business/campaigns/'+id+'/costs',{category:f.get('category'),basis:f.get('basis'),
       amount:Number(f.get('amount')),memo:f.get('memo'),idempotencyKey:f.get('key')})}>
       <Choice label="항목" name="category" options={costCategories}/>
       <Choice label="구분" name="basis" options={{actual:'실제 지출',estimated:'추정'}}/>
       <Input label="금액(원, 정정은 음수)" name="amount" type="number" required/>
       <Input label="메모" name="memo"/>
     </ConsoleForm>
     <p className="an-period">입력한 기록은 수정·삭제할 수 없어요. 잘못 입력했으면 음수 금액으로 정정 기록을 추가하세요.</p>
   </Panel>
   <Recommendations id={id} items={d.recommendations} version={d.recommendationVersion}/>
   <ReportFiles campaignId={id} revision={revision} create={[{label:'중간 보고서 만들기',body:{kind:'interim',campaignIds:[id]}},
     ...(['completed','archived'].includes(d.campaign.state)?[{label:'최종 결과 보고서 만들기',body:{kind:'final',campaignIds:[id]}}]:[])]}/>
   <Notes items={[...d.notes,'지표 기준 버전 '+d.metricVersion]}/>
 </>}</DataState>;
}
