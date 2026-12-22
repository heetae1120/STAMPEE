import {Disclosure} from '../compliance/Campaign';

import { useState, type FormEvent } from 'react';
import { Link, navigate } from '../router';
import { api, asKst, channels, displayTime, kinds, lines, localTime, type Application } from '../phase02/model';
import { ActionForm, Area, Field } from '../phase02/forms';
import { DataState, errorText, useBusinessData } from '../business/model';
import { reviewTime, progressLabel, stage, timeOr, week, type ApplicationDetail, type ReviewInput } from './model';

export function ActivityList({rows,current='',listPath='/my/experiences'}:{rows:Application[];current?:string;listPath?:string}){
 const states=[...new Set(rows.map(stage))];
 const visible=current?rows.filter(a=>stage(a)===current):rows;
 return <>
   <div className="rv-tags"><Link to={listPath} aria-current={!current?'page':undefined}>전체 {rows.length}</Link>
     {states.map(s=><Link key={s} to={listPath+'?status='+encodeURIComponent(s)} aria-current={current===s?'page':undefined}>{s} {rows.filter(a=>stage(a)===s).length}</Link>)}</div>
   {!visible.length&&<p className="rv-empty">표시할 활동이 없어요. <Link to="/experiences">체험단 찾기</Link></p>}
   <ul className="rv-list">{visible.map(a=><li key={a.id}><span className="rv-pill">{stage(a)}</span>
     <h3><Link to={'/my/experiences/'+a.id}>{a.title}</Link></h3>
     <p>{kinds[a.kind]} · {a.scheduled_at?'방문 '+timeOr(a.scheduled_at):a.status==='selected'?'리뷰 마감 '+timeOr(a.review_due):'신청 '+displayTime(a.created_at)}</p>
     {reviewTime(a)&&<strong className="rv-due">{reviewTime(a)}</strong>}
   </li>)}</ul>
 </>;
}
function Mission({a,refresh}:{a:ApplicationDetail;refresh:()=>void}){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const initial=a.draft??a.content;
 const canSubmit=!a.review_overdue&&a.status==='selected'&&a.experience_state==='completed'&&['experiencing','reviewing'].includes(a.campaign_state??'')&&(!a.review_status||a.review_status==='changes');
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();
   if(busy)return;
   const mode=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
   const form=new FormData(e.currentTarget);
   const payload:ReviewInput={url:String(form.get('url')??''),additional:lines(form.get('additional')),message:String(form.get('message')??''),
     missions:form.getAll('missions').map(Number),experienced:form.has('experienced'),disclosed:form.has('disclosed')};
   setBusy(true);setMessage('');setError(false);
   try{
     if(mode==='draft'){
       await api('/reviewer/applications/'+a.id+'/draft',payload,'PATCH');setMessage('초안을 저장했어요.');
     }else{
       await api('/me/applications/'+a.id+'/review',{...payload,channel:a.channel});setMessage('리뷰를 제출했어요.');refresh();
     }
   }catch(error){setMessage(errorText(error));setError(true);}
   finally{setBusy(false);}
 }
 return <section className="card p2-panel" id="mission"><h2>리뷰 미션</h2>
   <p>{channels[a.channel]} · 마감 {timeOr(a.review_due)}</p><strong className="rv-due">{reviewTime(a)}</strong><p>혜택 {a.details.benefit}</p><Disclosure item={a}/>
   {a.details.keywords.length>0&&<p>필수 정보·키워드 {a.details.keywords.join(' · ')}</p>}
   {a.details.notices.length>0&&<p>유의 사항 {a.details.notices.join(' · ')}</p>}
   <p>콘텐츠에 광고·상품 제공 사실을 표시하고, 실제 경험을 바탕으로 작성해 주세요.</p>
   {a.review_reason&&<p className="rv-highlight">운영자 안내 · {a.review_reason}</p>}
   {a.content&&<p><a href={a.content.url} target="_blank" rel="noopener noreferrer">제출한 콘텐츠</a></p>}
   {a.review_overdue&&<p className="notice warn">리뷰 마감이 지나 제출과 임시저장이 끝났어요. 도움이 필요하면 이 활동 관련 문의를 이용해 주세요.</p>}
   {canSubmit?<form className="form p2-form" onSubmit={submit} noValidate>
     <fieldset><legend>필수 미션 체크리스트</legend>{a.details.mission.map((mission,i)=><label key={i}>
       <input name="missions" type="checkbox" value={i} defaultChecked={initial?.missions.includes(i)}/> {mission}</label>)}
     </fieldset>
     <Field label="콘텐츠 HTTPS 주소" name="url" type="url" value={initial?.url}/>
     <Area label="추가 콘텐츠 HTTPS 주소 · 줄마다 하나" name="additional" value={initial?.additional}/>
     <Area label="운영자에게 전할 내용" name="message" value={initial?.message}/>
     <label><input name="experienced" type="checkbox" defaultChecked={initial?.experienced}/> 직접 체험했어요</label>
     <label><input name="disclosed" type="checkbox" defaultChecked={initial?.disclosed}/> 광고·제공 사실을 표시했어요</label>
     <div className="rv-actions"><button className="btn" type="submit" value="draft" disabled={busy}>임시저장</button>
      <button className="btn btn-primary" type="submit" value="submit" disabled={busy}>{a.review_status==='changes'?'보완 후 다시 제출':'최종 제출'}</button></div>
   </form>:<ul>{a.details.mission.map((mission,i)=><li key={i}>{mission}</li>)}</ul>}
   {message&&<p role={error?'alert':'status'}>{message}</p>}
 </section>;
}
export function ActivityDetail({id,revision,refresh}:{id:string;revision:number;refresh:()=>void}){
 const state=useBusinessData<ApplicationDetail>('/reviewer/applications/'+id,revision);
 const isSelected=(a:ApplicationDetail)=>a.status==='selected'&&a.campaign_state!=='cancelled';
 return <DataState state={state} retry={refresh}>{a=><>
    <Link to="/my/experiences">← 나의 체험단</Link>
    <header className="rv-section"><span className="rv-pill">{stage(a)}</span><h1>{a.title}</h1>
      <p>{a.brand} · {kinds[a.kind]} · {a.details.benefit}</p>
      <p>신청 {displayTime(a.created_at)} · 발표 {timeOr(a.announce_at)}</p>
      {a.status==='reserve'&&<p>예비 후보예요. 최종 선정 결과는 알림에서 확인하세요.</p>}
      {['excluded','cancelled'].includes(a.status)&&<p>이번 신청은 종료됐어요. <Link to="/experiences">다른 체험단 찾기</Link></p>}
      {isSelected(a)&&!a.review_overdue&&<p>다음 할 일 · {a.review_status==='changes'?'보완 의견 확인':a.experience_state==='completed'&&!a.review_status?'리뷰 미션 작성':
        ['submitted','approved','rejected'].includes(a.review_status??'')?'리뷰 상태 확인':a.kind==='visit'?'방문 일정과 매장 안내 확인':'체험 진행 상태 확인'}</p>}
    </header>
    {['applied','reserve'].includes(a.status)&&['open','closed','selecting'].includes(a.campaign_state??'')&&<ActionForm button="신청 취소"
      run={()=>api('/me/applications/'+id+'/cancel',{})} onDone={refresh}>{null}</ActionForm>}
    {isSelected(a)&&a.details.visit&&<section className="card p2-panel"><h2>방문 일정과 매장 안내</h2>
      <p>{a.experience_state&&progressLabel(a.experience_state)} · {timeOr(a.scheduled_at)}</p>
      {a.preferred_at&&<p>제출한 희망 일정 {displayTime(a.preferred_at)} · 운영 확인 대기</p>}
      <p>{a.details.venue} · {a.details.visit.address} · {a.details.visit.hours}</p>
      <p>{a.details.visit.reservation?'방문 전 예약 필요':'별도 예약 없음'} · 동반 {a.details.visit.companions}명 · 제외 요일 {a.details.visit.excludedDays.map(i=>week[i]).join(', ')||'없음'}</p>
      <p>{a.details.visit.menu} · 추가 비용 {a.details.visit.extraCost}</p>
      {a.details.visit.naverUrl&&<a href={a.details.visit.naverUrl} target="_blank" rel="noopener noreferrer">네이버 지도 열기</a>}
      {a.campaign_state==='experiencing'&&['pending','scheduled'].includes(a.experience_state??'')&&<ActionForm button={a.scheduled_at?'방문 일정 변경 요청':'희망 일정 제출'}
        run={f=>api('/reviewer/applications/'+id+'/visit',{preferredAt:asKst(String(f.get('preferredAt'))),reason:f.get('reason')})} onDone={refresh}>
        <Field label="희망 방문 일시 (한국 시간)" name="preferredAt" type="datetime-local" value={a.preferred_at?localTime(a.preferred_at):undefined} required/>
        <Field label="운영자에게 전달할 내용" name="reason" required/>
      </ActionForm>}
    </section>}
    {isSelected(a)&&a.details.delivery&&<section className="card p2-panel"><h2>배송과 수령</h2>
      <p>{a.experience_state&&progressLabel(a.experience_state)} · 배송 예정 {timeOr(a.details.delivery.expectedAt)}</p>
      <p>{a.details.delivery.options.join(' · ')||'별도 옵션 없음'} · {a.details.delivery.method}</p>
      {a.tracking&&<p>송장번호 {a.tracking}</p>}
      {a.shipping?<p>등록 배송지 {a.shipping.name} · {a.shipping.address} · {a.shipping.phone}</p>:<p>체험 배송에만 사용합니다.</p>}
      {__HOSTED__&&a.campaign_state==='experiencing'&&['pending','preparing'].includes(a.experience_state??'')&&<ActionForm secondary button="배송 정보 저장" onDone={refresh} run={f=>api('/me/applications/'+a.id+'/experience',{action:'shipping_info',reason:'체험 배송',shipping:Object.fromEntries(f)})}>
       <Field name="name" label="받는 분" required/><Field name="phone" label="배송 연락처" required/><Field name="address" label="체험 배송 주소" required/>
      </ActionForm>}
      {['pending','preparing'].includes(a.experience_state??'')?<Link to={'/my/support?application='+id+'&kind=shipping'}>배송 정보 수정 요청</Link>:<p>발송 이후에는 배송지 변경 가능 여부를 운영자에게 문의해 주세요.</p>}
      {a.campaign_state==='experiencing'&&a.experience_state==='shipped'&&<ActionForm button="상품 수령 확인"
        run={()=>api('/me/applications/'+id+'/experience',{action:'received',reason:'리뷰어 수령 확인'})} onDone={refresh}>{null}</ActionForm>}
    </section>}
    <Mission a={a} refresh={refresh}/>
    <div className="rv-actions"><Link to={'/my/support?application='+id+'&kind='+(a.kind==='visit'?'venue':a.kind==='delivery'?'shipping':'mission')}>이 활동 관련 문의</Link>
      <Link to={'/my/notifications?campaign='+a.campaign_id}>관련 알림</Link><Link to={'/experiences/'+a.campaign_id}>공고 보기</Link></div>
 </>}</DataState>;
}
