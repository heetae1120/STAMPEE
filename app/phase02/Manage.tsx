import {checks,Checklist} from '../compliance/Campaign';

import { auditLabel } from '../admin/auditLabels';
import { PublicReviewer } from '../reviewer/AdminReviewer';
import {useState} from 'react';
import {Link,navigate} from '../router';
import {ActionForm,Area,CampaignForm,Field,Select} from './forms';
import {api,asKst,channels,displayTime,kinds,label,type Actor,type Application,type Audit,type Campaign,type Ledger,type Management,type Meta,type Overview,type Report} from './model';

const moves:Record<string,string[]>={draft:['pending','cancelled'],pending:['approved','changes','cancelled'],changes:['pending','cancelled'],
 approved:['scheduled','open','cancelled'],scheduled:['open','cancelled'],open:['closed','cancelled'],closed:['selecting','cancelled'],
 selecting:['experiencing','cancelled'],experiencing:['reviewing','cancelled'],reviewing:['completed','cancelled'],
 completed:['archived'],cancelled:['archived']};
const stage:Record<string,Record<string,string[]>>={
 visit:{pending:['scheduled'],scheduled:['scheduled','completed','no_show','disputed'],no_show:['disputed'],disputed:['scheduled','completed','no_show']},
 delivery:{pending:['shipping_info','preparing'],preparing:['shipping_info','shipped'],shipped:['received','disputed'],received:['completed','disputed'],disputed:['received','completed']},
 editorial:{pending:['completed','disputed'],disputed:['completed']},
};
type Change=(path:string,body:unknown,method?:string)=>Promise<unknown>;
const choices=(values:string[])=>Object.fromEntries(values.map(value=>[value,label(value)]));

export function LedgerList({rows}:{rows:Ledger[]}){
 return <ul className="p2-log">{rows.map(row=><li key={row.id}>{row.amount>0?'+':''}{row.amount} · {row.reason} · {displayTime(row.created_at)}</li>)}</ul>;
}
function History({rows}:{rows:Audit[]}){
 return <ul className="p2-log">{rows.map((row,i)=><li key={i}><b title={row.action}>{auditLabel(row.action)}</b> · {row.reason} · {row.actor_id??'일정 자동 처리'} · {displayTime(row.created_at)}</li>)}</ul>;
}

export function AdminOverview({overview,change}:{overview:Overview;change:Change}){
 const names:Record<string,string>={campaigns:'전체 체험단',open:'모집 중',applications:'전체 신청자',selected:'선정 리뷰어',experiencing:'진행 중인 체험',pending_reviews:'검수 대기',completed_reviews:'완료 리뷰',overdue:'마감 초과'};
 return <>
  <h2>운영 현황</h2><dl className="p2-metrics">{Object.entries(names).map(([key,name])=><div className="card p2-panel" key={key}><dt>{name}</dt><dd>{overview.totals[key]}</dd></div>)}</dl>
  <details className="card p2-panel"><summary>스탬프 지급 내역 및 수동 조정</summary><LedgerList rows={overview.ledger}/>
   <ActionForm button="조정 저장" run={f=>change('/admin/stamps/adjust',{accountId:f.get('accountId'),amount:Number(f.get('amount')),reason:f.get('reason')})}>
    <Select label="리뷰어" name="accountId" options={{rookie:'신규 리뷰어',active:'활동 중인 리뷰어',excellent:'우수 리뷰어'}}/>
    <Field label="조정 수량" name="amount" type="number" required/><Area label="조정 사유" name="reason" required/>
   </ActionForm>
  </details>
  <details className="card p2-panel"><summary>스티커 지급 내역</summary><ul>{overview.stickers.map(s=><li key={s.account_id+':'+s.sticker_id}>{s.account_id} · {s.sticker_id} · {displayTime(s.awarded_at)}</li>)}</ul></details>
  <details className="card p2-panel"><summary>전체 운영 이력</summary><History rows={overview.audit}/></details>
 </>;
}

export function ManagerList({rows,actor,meta,change}:{rows:Campaign[];actor:Actor;meta:Meta;change:Change}){
 return <>
  <h2>체험단 등록 및 관리</h2>
  <details className="card p2-panel"><summary>새 체험단 등록</summary><CampaignForm meta={meta} admin={actor.role==='admin'} save={async body=>{
   const c=await api<Campaign>('/manage/campaigns',body);
   navigate('/admin?campaign='+c.id);
  }}/></details>
  <p>검수 대기 {rows.filter(c=>c.state==='pending').length}건 · 공고 제목을 열어 검수, 선정, 리뷰를 처리하세요.</p>
  <ul className="p2-log">{[...rows].sort((a,b)=>Number(b.state==='pending')-Number(a.state==='pending')).map(c=><li key={c.id}><Link to={'/admin?campaign='+c.id}>{c.title}</Link> · {kinds[c.kind]} · {label(c.state)}</li>)}</ul>
  {!rows.length&&<p>등록된 체험단이 없어요.</p>}
 </>;
}
function ExperienceForm({a,c,change}:{a:Application;c:Campaign;change:Change}){
 const moves=stage[c.kind][a.experience_state??'']??[];
 const [action,setAction]=useState(moves[0]??'');
 return <>
  <p>체험 상태: {label(a.experience_state??'pending')}{a.scheduled_at?' · '+displayTime(a.scheduled_at):''}{a.tracking?' · 송장 '+a.tracking:''}</p>
  {a.preferred_at&&<p>희망 일정 {displayTime(a.preferred_at)}</p>}
  {a.schedule_request&&<p>일정 요청: {a.schedule_request}</p>}{a.shipping_registered&&<p>배송 정보 등록 완료</p>}
  {c.state==='experiencing'&&moves.length>0&&<ActionForm button="체험 변경 저장" run={f=>change('/manage/applications/'+a.id+'/experience',{
   action,reason:f.get('reason'),scheduledAt:asKst(String(f.get('scheduledAt')??'')),tracking:f.get('tracking'),
   shipping:{name:f.get('shippingName'),address:f.get('shippingAddress'),phone:f.get('shippingPhone')},
  })}>
   <Select label="체험 처리" name="action" value={action} onChange={setAction} options={choices(moves)}/>
   {action==='scheduled'&&<Field label="방문 일정 (KST)" name="scheduledAt" type="datetime-local" required/>}
   {action==='shipped'&&<Field label="송장번호" name="tracking" required/>}
   {action==='shipping_info'&&<><p>개발용 가상 배송 정보만 사용하세요.</p>
    <Field label="수령인" name="shippingName" required/><Field label="주소" name="shippingAddress" required/><Field label="연락처" name="shippingPhone" required/></>}
   <Area label="처리 사유" name="reason" required/>
  </ActionForm>}
 </>;
}
function Applicant({c,a,actor,change}:{c:Campaign;a:Application;actor:Actor;change:Change}){
 return <details className="card p2-panel">
  <summary>{a.nickname} · {label(a.status)} · {channels[a.channel]}</summary>
  <PublicReviewer application={a}/>
  <p>신청 {displayTime(a.created_at)} · <a href={a.channel_url} target="_blank" rel="noreferrer">채널 열기</a></p>
  <p>{a.message}</p><p>{a.plan}</p>{a.availability&&<p>방문 가능 일정: {a.availability}</p>}
  <p>참여 {a.participated??0}회 · 승인 {a.approved??0}회 · 미션 이행률 {a.participated?Math.round(100*(a.approved??0)/a.participated)+'%':'기록 없음'}</p>
  {a.history?.length?<ul>{a.history.map((h,i)=><li key={i}>{h.title} · {h.category} · {h.review?label(h.review):'리뷰 미제출'}</li>)}</ul>:null}
  <ActionForm button="운영 메모 추가" run={f=>change('/manage/applications/'+a.id+'/note',{reason:f.get('reason')})}><Area label="운영자 메모" name="reason" required/></ActionForm>
  {a.status==='selected'&&<ExperienceForm key={a.experience_state} a={a} c={c} change={change}/>}
  {a.content&&<section><h3>리뷰 · {label(a.review_status??'')}</h3><a href={a.content.url} target="_blank" rel="noreferrer">제출 링크</a>
   <ul>{a.content.additional.map(url=><li key={url}><a href={url} target="_blank" rel="noreferrer">{url}</a></li>)}</ul>
   <p>{a.content.message}</p><p>체험 확인 {a.content.experienced?'예':'아니요'} · 제공 표기 {a.content.disclosed?'예':'아니요'}</p>
   {!!a.decisions?.length&&<ul>{a.decisions.map(d=><li key={d.revision}>{d.revision}차 · {label(d.decision)} · {d.reason}</li>)}</ul>}
   {actor.role==='admin'&&a.review_status==='submitted'&&<ActionForm button="리뷰 검수 저장" run={f=>change('/admin/reviews/'+a.review_id+'/decision',{
    revision:a.revision,decision:f.get('decision'),reason:f.get('reason'),experienced:f.has('experienced'),mission:f.has('mission'),disclosed:f.has('disclosed'),
   })}>
    <Select label="검수 결과" name="decision" options={{approved:'승인',changes:'보완 요청',rejected:'반려'}}/>
    <label><input type="checkbox" name="experienced"/> 체험 확인</label>
    <label><input type="checkbox" name="mission"/> 필수 미션 확인</label>
    <label><input type="checkbox" name="disclosed"/> 제공 사실 표기 확인</label>
    <Area label="검수 사유" name="reason"/>
   </ActionForm>}
  </section>}
 </details>;
}
export function ManagerDetail({data,actor,meta,report,change,query}:{data:Management;actor:Actor;meta:Meta;report?:Report;change:Change;query:URLSearchParams}){
 const {campaign:c,applicants,audit}=data;
 const states=(moves[c.state]??[]).filter(next=>(actor.role==='admin'||next==='pending')&&
    !(c.free_recruitment&&['scheduled','open'].includes(next)));
 return <>
  <Link to="/admin/campaigns">← 캠페인 목록</Link>
  <h1 className="h1">{c.title}</h1><p>{kinds[c.kind]} · {label(c.state)} · 기준 버전 {c.version}</p>
  <p>{c.details.brand} · 정원 {c.quota}명 · {c.details.premierChannel?
    channels[c.details.premierChannel]+' 프리미어 전용':c.channels.map(k=>channels[k]).join(', ')} · 승인 시 스탬프 {c.stamps}개</p>
  <p>{c.details.offer} · {c.details.benefit} · {c.details.mission.join(' / ')}</p>
  {c.free_recruitment&&<p>무료 모집 · 검수 승인 후 브랜드 소유자가 주문 없이 직접 공개하거나 예약합니다.</p>}
  {__HOSTED__&&!c.free_recruitment&&c.state==='approved'&&<p>승인만으로 공개되지 않아요. 조직 소유자가 주문 후 공개를 요청해야 합니다.</p>}
  {states.length>0&&<ActionForm button="캠페인 상태 변경" run={f=>change('/manage/campaigns/'+c.id+'/state',{checks:checks(f),state:f.get('state'),version:c.version,reason:f.get('reason')})}>
   {states.includes("approved")&&<Checklist/>}<Select label="다음 상태" name="state" options={choices(states)}/><Area label="변경 사유" name="reason" required/>
  </ActionForm>}
  {(['draft','changes'].includes(c.state)||c.state==='pending'&&actor.role==='admin')&&<details className="card p2-panel"><summary>등록 내용 수정</summary>
   <CampaignForm key={c.version} campaign={c} meta={meta} admin={actor.role==='admin'} save={body=>change('/manage/campaigns/'+c.id,body,'PATCH')}/>
  </details>}
  <h2>신청자 및 진행 관리</h2>
  <form className="form p2-filters" onSubmit={e=>{
   e.preventDefault();const values=new URLSearchParams(query);const f=new FormData(e.currentTarget);
   for(const key of ['q','status']){const value=String(f.get(key)??'').trim();if(value)values.set(key,value);else values.delete(key);}
   navigate('/admin?'+values,{keepScroll:true});
  }}><Field label="닉네임 또는 채널 검색" name="q" value={query.get('q')??''}/>
   <Select label="신청 상태" name="status" options={{'':'전체',...choices(['applied','reserve','selected','excluded','cancelled'])}} value={query.get('status')??''}/>
   <button className="btn">신청자 검색</button>
  </form>
  {c.state==='selecting'&&applicants.length>0&&<ActionForm button="선정 상태 저장" run={f=>change('/manage/campaigns/'+c.id+'/selection',{ids:f.getAll('ids'),status:f.get('status'),reason:f.get('reason')})}>
   <fieldset><legend>개별 또는 다중 선택</legend>{applicants.filter(a=>a.status!=='cancelled').map(a=><label key={a.id}><input type="checkbox" name="ids" value={a.id}/> {a.nickname} · {label(a.status)} {a.candidate?.submitted_at?'· 사업자 추천 후보':''}</label>)}</fieldset>
   <Select label="선정 처리" name="status" options={{selected:'선정',reserve:'예비 선정',excluded:'선정 제외',applied:'선정 취소'}}/>
   <Area label="선정 처리 사유" name="reason" required/>
  </ActionForm>}
  {applicants.map(a=><Applicant key={a.id} a={a} c={c} actor={actor} change={change}/>)}
  {!applicants.length&&<p>표시할 신청자가 없어요.</p>}
  {report&&<details className="card p2-panel"><summary>캠페인 결과 보고서</summary>
    <p>계획 기간 {displayTime(report.period.start)} ~ {displayTime(report.period.end)}</p>
    {report.publishedAt&&<p>공개 {displayTime(report.publishedAt)}{report.completedAt?' · 완료 '+displayTime(report.completedAt):''}</p>}
    <p>모집 {report.quota} · 신청 {report.total}(취소 {report.cancelled}) · 선정 {report.selected} · 체험 완료 {report.experienced}</p>
    <p>제출 {report.submitted} · 승인 {report.approved} · 완료율 {report.completionRate===null?'집계 전':Math.round(report.completionRate*100)+'%'} · 지급 스탬프 {report.stamps}</p>
    <ul>{Object.entries(report.byChannel).map(([ch,n])=><li key={ch}>{channels[ch as keyof typeof channels]} {n}건</li>)}</ul>
    <ul>{report.content.map(({channel,url},i)=><li key={i}><a href={url} target="_blank" rel="noreferrer">{channels[channel]} · {url}</a></li>)}</ul>
  </details>}
  <details className="card p2-panel"><summary>캠페인 운영 이력</summary><History rows={audit}/></details>
 </>;
}
