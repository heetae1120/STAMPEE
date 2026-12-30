import {freeRecruitment} from '../auth/managed';
import { PublicReviewer } from '../reviewer/AdminReviewer';
import {useState} from 'react';
import { Link, navigate } from '../router';
import { ActionForm, Area, Field, Select } from '../phase02/forms';
import { api, asKst, categories, channels, displayTime, kinds, label, localTime, timing, timeKeys, type Meta } from '../phase02/model';
import { auditLabels, DataState } from './model';

// Which schedule steps are behind the campaign, read from its server state (not the browser clock).
const stateOrder=['scheduled','open','closed','selecting','experiencing','reviewing','completed','archived'];
const reachedAt:Record<string,number>={recruit_start:1,recruit_end:2,announce_at:4,experience_start:4,experience_end:5,review_due:6};
import { CampaignAnalyticsView } from './Analytics';
import { inquiryKinds, percent, saveCsv, Section, useBusinessData, type BusinessCampaign, type BusinessDetail, type BusinessReport, type DirectoryRecord, type WorkApplication } from './model';
import Wizard from './Wizard';

type Change=(url:string,body:unknown,method?:string)=>Promise<unknown>;
const root='/business/campaigns/';
const moves:Record<string,Record<string,string[]>>={
 visit:{pending:['scheduled'],scheduled:['scheduled','completed','no_show'],disputed:['scheduled','completed','no_show']},
 delivery:{pending:['preparing'],preparing:['shipped'],received:['completed'],disputed:['completed']},
 editorial:{pending:['completed'],disputed:['completed']},
};
function Shipping({id}:{id:string}){
 const [info,set]=useState<{name:string;phone:string;address:string}>();
 return info?<p>{info.name} · {info.phone} · {info.address} <button onClick={()=>set(undefined)}>닫기</button></p>:
  <ActionForm button="배송지 열람" secondary run={async f=>set(await api('/manage/applications/'+id+'/shipping',{reason:f.get('reason')}))}>
    <Select name="reason" label="열람 목적" options={{delivery:'체험 배송',delivery_issue:'배송 문제 해결'}}/>
  </ActionForm>;
}
function Experience({application:a,c,change}:{application:WorkApplication;c:BusinessCampaign;change:Change}){
 const states=moves[c.kind][a.experience_state??'']??[];
 const [action,setAction]=useState(states[0]??'');
 return <article className="biz-item">
   <h3>{a.nickname} · {label(a.experience_state??'pending')}</h3>
   {a.preferred_at&&<p>희망 일정 {displayTime(a.preferred_at)}</p>}{a.scheduled_at&&<p>예정 {displayTime(a.scheduled_at)}</p>}{a.schedule_request&&<p>일정 변경 요청 · {a.schedule_request}</p>}
   {__HOSTED__&&a.shipping_registered&&c.state==='experiencing'&&['pending','preparing','shipped'].includes(a.experience_state??'')&&<Shipping id={a.id}/>}
   {a.tracking&&<p>송장번호 {a.tracking}</p>}
   {c.state==='experiencing'&&states.length>0&&<ActionForm button="진행 상태 저장" run={f=>change('/manage/applications/'+a.id+'/experience',
     {action:f.get('action'),reason:f.get('reason'),scheduledAt:asKst(String(f.get('scheduledAt')??'')),tracking:f.get('tracking')})}>
     <Select label="진행 상태" name="action" options={Object.fromEntries(states.map(s=>[s,label(s)]))} onChange={setAction}/>
     {action==='scheduled'&&<Field label="방문 일정 (KST)" name="scheduledAt" type="datetime-local" value={a.scheduled_at?localTime(a.scheduled_at):undefined} required/>}
     {action==='shipped'&&<Field label="송장번호" name="tracking" required/>}
     <Field label="변경 사유" name="reason" required/>
   </ActionForm>}
   <Link to={'/business/inquiries?campaign='+c.id+'&application='+a.id+'&kind=operation'}>운영자에게 문의</Link>
 </article>;
}
const canNominate=(a:WorkApplication)=>['applied','reserve'].includes(a.status)&&!a.candidate?.submitted_at;
function Applicant({a,change,selection}:{a:WorkApplication;change:Change;selection:boolean}){
 return <details className="biz-item">
   <summary><strong>{a.nickname}</strong> · {channels[a.channel]} · {label(a.status)} {a.candidate?.submitted_at?'· 후보 제출됨':''}</summary>
   <PublicReviewer application={a}/>
   {a.channel_url&&<p><a href={a.channel_url} target="_blank" rel="noopener noreferrer">콘텐츠 채널 방문</a></p>}
   <p>이전 체험 완료 {a.completed}회 · 승인 이력 {a.approved??0}회 · 이전 승인 리뷰 미션 이행률 {percent(a.mission_rate)}</p>
   {a.message===undefined?<p>최종 선정 후에 신청 메시지와 제작 계획을 확인할 수 있어요.</p>:<><p>신청 메시지 · {a.message}</p><p>콘텐츠 계획 · {a.plan}</p></>}{a.availability&&<p>가능 일정 · {a.availability}</p>}
   {a.history?.length?<ul>{a.history.map((h,i)=><li key={i}>{h.title} · {categories[h.category as keyof typeof categories]??h.category}{h.region?' · '+h.region:''} · {h.review?label(h.review):'리뷰 기록 없음'}</li>)}</ul>:null}
   {(a.status!=='cancelled'||a.candidate?.bookmarked)&&<ActionForm button={a.candidate?.bookmarked?'관심 해제':'관심 저장'} run={()=>change('/business/applicants/'+a.id+'/bookmark',{bookmarked:!a.candidate?.bookmarked})}>{null}</ActionForm>}
   {selection&&canNominate(a)&&<label><input type="checkbox" name="ids" value={a.id} form="biz-candidates"/> 선정 요청에 포함</label>}
 </details>;
}
function Applicants({applicants,selecting,id,change}:{applicants:WorkApplication[];selecting:boolean;id:string;change:Change}){
 const active=applicants.filter(a=>a.status!=='cancelled');
 const selection=selecting&&active.some(canNominate);
 return <Section title="체험단 신청자">
    {active.length>1&&<details className="biz-comparison"><summary>신청자 비교 · 취소 제외 {active.length}명</summary>
      <ul className="biz-compare">{active.map(a=><li key={a.id}><strong>{a.nickname}</strong>
       <span>{channels[a.channel]}</span><span>{label(a.status)}</span>
       <span>{a.participated==null?'이력 비공개':`체험 ${a.participated}건`}</span>
       <span>{a.candidate?.submitted_at?'후보 제출됨':'후보 미제출'}</span></li>)}</ul>
    </details>}
    {!applicants.length&&<p>조건에 맞는 신청자가 없어요.</p>}
    {selection&&<form id="biz-candidates" onSubmit={e=>e.preventDefault()}/>}
    {applicants.map(a=><Applicant key={a.id} a={a} change={change} selection={selection}/>)}
    {selection&&<ActionForm button="선정 후보 제출" run={()=>change(root+id+'/candidates',{ids:new FormData(document.getElementById('biz-candidates') as HTMLFormElement).getAll('ids')})}>
     <p>운영자가 후보를 검토한 뒤 최종 선정합니다.</p>
    </ActionForm>}
 </Section>;
}
function Content({a,c}:{a:WorkApplication;c:BusinessCampaign}){
 const [status,setStatus]=useState('');
 return <article className="biz-item"><h3>{a.nickname} · {channels[a.channel]}</h3>
   <p>{label(a.review_status??'')} {a.submitted_at?'· '+displayTime(a.submitted_at):''}</p>
   {__HOSTED__&&<p>{a.usage?<>이용 범위 · {a.usage.purpose} · {a.usage.channel} · {displayTime(a.usage.expires_at)}까지 · {a.usage.conditions}</>:'광고 등 콘텐츠 재사용 권한 없음'}</p>}
   <p>제출 시 체크한 미션 {a.content?.missions.length??0} / {c.details.mission.length} {a.review_reason?'· '+a.review_reason:''}</p>
   {a.content&&<ul>{[a.content.url,...a.content.additional].map((url,i)=><li key={i}>
     <a href={url} target="_blank" rel="noopener noreferrer">{i===0?'원문 열기':'추가 콘텐츠 '+i}</a>
     {' '}<button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(url);setStatus('URL을 복사했어요.');}catch{setStatus('원문 링크에서 주소를 복사해 주세요.');}}}>URL 복사</button>
    </li>)}</ul>}
   <span role="status">{status}</span>
   <Link to={'/business/inquiries?campaign='+c.id+'&application='+a.id+'&kind=content'}>미션 누락·검토 요청</Link>
 </article>;
}
function Export({id,filters}:{id:string;filters?:URLSearchParams}){
 return <ActionForm button="CSV 다운로드" run={async()=>saveCsv(await api<{filename:string;csv:string}>(filters?'/business/campaigns/'+id+'/content-export?'+filters:'/business/reports/'+id+'?format=csv'))}>{null}</ActionForm>;
}
function ReportView({id,revision}:{id:string;revision:number}){
 const data=useBusinessData<BusinessReport>('/business/reports/'+id,revision);
 return <DataState state={data}>{r=><Section title="캠페인 결과 보고서">
   <p>{r.campaign.details.brand} {r.campaign.details.venue&&'· '+r.campaign.details.venue} · {kinds[r.campaign.kind]} · {label(r.state)}</p>
   <p>계획 {displayTime(r.period.start)} ~ {displayTime(r.period.end)}</p>
   <p>실제 공개 {r.publishedAt?displayTime(r.publishedAt):'공개 전'} · 실제 완료 {r.completedAt?displayTime(r.completedAt):'완료 전'}</p>
   <dl className="biz-values">{Object.entries({'모집 정원':r.quota,'전체 신청':r.total,'신청 취소':r.cancelled,'최종 선정':r.selected,'유효 신청 경쟁률':r.competition==null?'집계 대기':r.competition.toFixed(1)+':1',
     '체험 완료':r.experienced,'리뷰 제출':r.submitted,'최종 승인':r.approved,'지급 스탬프':r.stamps,'리뷰 완료율':percent(r.completionRate),'미션 이행률':percent(r.missionRate)})
     .map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
   <ul>{Object.entries(channels).map(([key,name])=><li key={key}>{name} {r.byChannel[key]??0}건</li>)}</ul>
   {r.content.length===0?<p>승인된 콘텐츠가 없어요.</p>:<ul>{r.content.map((x,i)=><li key={i}><a href={x.url} target="_blank" rel="noopener noreferrer">{channels[x.channel]} · 콘텐츠 {i+1}</a></li>)}</ul>}
   <Export id={id}/><Link to={root+id+'?tab=clone'}>이 캠페인 재진행</Link>
   {' · '}<Link to={'/business/inquiries?campaign='+id+'&kind=report'}>운영자 상담 요청</Link>
 </Section>}</DataState>;
}
const tabs={overview:'현황',applicants:'신청자',progress:'체험 진행',reviews:'리뷰 콘텐츠',report:'보고서',clone:'복제·재진행'};
export function CampaignWork({owner,id,query,refresh,revision,brands,venues,meta,verified}:{owner?:boolean;verified?:boolean;id:string;query:URLSearchParams;refresh:()=>void;revision:number;brands:DirectoryRecord[];venues:DirectoryRecord[];meta:Meta}){
 const tab=query.get('tab')??'overview';
 const result=useBusinessData<BusinessDetail>(root+id+'?'+query,revision);
 const change:Change=async(url,body,method)=>{await api(url,body,method);refresh();};
 return <DataState state={result} retry={refresh}>{({campaign:c,applicants,audit})=><>
   <p className="biz-caption">{c.details.brand} {c.details.venue&&'· '+c.details.venue}</p>
   <h1>{c.title}</h1><span className="biz-badge">{label(c.state)}</span>
   {c.free_recruitment&&<span className="biz-badge">무료 모집</span>}
   {c.free_recruitment&&c.state==='approved'&&(freeRecruitment&&owner?
     <ActionForm button="무료 모집 공개 또는 예약" run={()=>api(root+id+'/publish-free',{version:c.version})} onDone={refresh}>
       <p>모집 비용은 없어요. {displayTime(c.recruit_start)} 전에는 예약되고, 모집 기간 중에는 바로 공개됩니다.</p>
     </ActionForm>:<p>무료 모집이 허용된 환경에서 브랜드 소유자가 공개할 수 있어요.</p>)}
   {c.free_recruitment&&['scheduled','open'].includes(c.state)&&<p role="status">
     {c.state==='scheduled'?'무료 모집을 예약했어요. 시작 시각에 승인 조건을 다시 확인합니다.':'무료 모집 중입니다.'}
     {' '}<Link to={'/experiences/'+c.id}>공고 보기</Link></p>}
   {__HOSTED__&&freeRecruitment&&!c.free_recruitment&&c.state==='approved'&&<p>기존 주문 대상 공고예요. 무료로 모집하려면 복제한 뒤 다시 검토를 요청하세요.</p>}
   {__HOSTED__&&!freeRecruitment&&!c.free_recruitment&&c.state==='approved'&&<Link className="btn" to={'/business/shop?campaign='+id}>확정 견적과 주문</Link>}
   {query.get('saved')==='retry'?<p role="alert">초안은 저장했지만 검토 요청을 마치지 못했어요. 인증 상태와 공고 내용을 확인한 뒤 편집에서 다시 요청하세요.</p>:query.get('saved')&&<p role="status">{query.get('saved')==='review'?'운영자에게 검토를 요청했어요.':'임시저장했어요.'}</p>}
   <nav className="biz-tabs" aria-label="캠페인 업무">{Object.entries(tabs).map(([key,name])=><Link key={key} to={root+id+'?tab='+key} aria-current={tab===key?'page':undefined}>{name}</Link>)}</nav>
   {tab==='edit'&&['draft','changes'].includes(c.state)&&<Wizard verified={verified} key={c.version} campaign={c} brands={brands} venues={venues} meta={meta}/>}
   {tab==='overview'&&<>
    {c.state==='changes'&&<p className="biz-note">보완 사유 · {audit.find(a=>a.action==='campaign.state')?.reason} · 편집 후 다시 검토를 요청하세요.</p>}
    <Section title="모집과 체험 일정"><p>{kinds[c.kind]} · {c.quota}명 모집 · {c.details.premierChannel?
      channels[c.details.premierChannel]+' 프리미어 전용':c.channels.map(k=>channels[k]).join(', ')}</p>
      <ol className="biz-timeline">{timeKeys.map(k=>{const done=stateOrder.indexOf(c.state)>=reachedAt[k];
        return <li key={k} data-done={done?'':undefined}><span>{timing[k]}{done&&<span className="sr-only"> · 지난 단계</span>}</span><time dateTime={c[k]}>{displayTime(c[k])}</time></li>;})}</ol>
      {['draft','changes'].includes(c.state)&&<p><Link className="biz-primary" to={root+id+'?tab=edit'}>편집 및 검토 요청</Link></p>}
      {!['draft','changes'].includes(c.state)&&<Link to={'/business/inquiries?campaign='+id+'&kind=operation'}>캠페인 수정 요청</Link>}
    </Section>
    <Section title="운영자 검토 및 활동">{audit.length?<ul className="ui-rows">{audit.map((entry,i)=><li key={i}>
      <span className="ui-row-main"><b>{auditLabels[entry.action]??'운영 기록'}</b>{entry.reason&&<span className="ui-row-meta">{entry.reason}</span>}</span>
      <time className="biz-when" dateTime={entry.created_at}>{displayTime(entry.created_at)}</time></li>)}</ul>:<p className="biz-empty-line">아직 운영 기록이 없어요.</p>}</Section>
   </>}
   {['applicants','reviews'].includes(tab)&&<form className="biz-filters" key={query.toString()} onSubmit={e=>{
     e.preventDefault();const values=new URLSearchParams({tab});
     new FormData(e.currentTarget).forEach((value,key)=>{if(value)values.set(key,String(value));});
     navigate(root+id+'?'+values);
   }}>
    <Field label="닉네임 검색" name="q" value={query.get('q')??''}/>
    <Select label="채널" name="channel" options={{'':'모든 채널',...channels}} value={query.get('channel')??''}/>
    {tab==='applicants'?<Select label="이전 체험" name="history" options={{'':'전체',experienced:'체험 완료 이력 있음',new:'체험 완료 이력 없음'}} value={query.get('history')??''}/>:
     <Select label="검수 상태" name="review" options={{'':'전체',submitted:'검수 대기',approved:'승인',changes:'보완 요청',rejected:'반려'}} value={query.get('review')??''}/>}
    <button type="submit">필터 적용</button>
   </form>}
   {tab==='applicants'&&<Applicants applicants={applicants} selecting={c.state==='selecting'} id={id} change={change}/>}
   {tab==='progress'&&<Section title="선정 리뷰어 체험 진행">
    {!applicants.some(a=>a.status==='selected')&&<p>선정된 리뷰어가 없어요.</p>}
    {applicants.filter(a=>a.status==='selected').map(a=><Experience key={a.id+'-'+a.experience_state} application={a} c={c} change={change}/>)}
   </Section>}
   {tab==='reviews'&&<Section title="제출 콘텐츠">
     <p>콘텐츠를 광고나 상품 상세에 재사용하려면 권리자의 별도 동의가 필요합니다.</p>
     {!applicants.some(a=>a.review_status)&&<p>조건에 맞는 콘텐츠가 없어요.</p>}
     {applicants.filter(a=>a.review_status).map(a=><Content key={a.id} a={a} c={c}/>)}<Export id={id} filters={query}/>
   </Section>}
   {tab==='report'&&<><CampaignAnalyticsView id={id} revision={revision} refresh={refresh}/><ReportView id={id} revision={revision}/></>}
   {tab==='clone'&&<Section title="새 캠페인으로 복제">
    {c.details.premierChannel&&<p>{channels[c.details.premierChannel]} 프리미어 전용 조건도 함께 복사됩니다.</p>}
    <p>이전 설정을 새 초안에 복사합니다. 모집 시작일을 기준으로 일정이 이동하며, 저장 후 날짜와 조건을 다시 수정할 수 있어요.</p>
    <ActionForm button="새 초안 만들기" run={async f=>{
      const saved=await api<BusinessCampaign>(root+id+'/clone',{title:f.get('title'),recruit_start:asKst(String(f.get('recruit_start'))),quota:Number(f.get('quota'))});
      navigate(root+saved.id+'?tab=edit');refresh();
    }}><Field label="새 캠페인명" name="title" value={c.title+' 재진행'} required/>
      <Field label="새 모집 시작 (KST)" name="recruit_start" type="datetime-local" required/>
      <Field label="새 모집 인원" name="quota" type="number" value={Number(query.get('quota'))>0?Number(query.get('quota')):c.quota} required/>
      {query.get('quota')&&<p>성과 분석 제안에 따라 모집 인원을 채워 두었어요. 저장 전에 직접 확인해 주세요.</p>}
    </ActionForm>
   </Section>}
 </>}</DataState>;
}
