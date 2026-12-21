
import { Link } from '../router';
import { ActionForm, Area, Field, Select } from '../phase02/forms';
import { api, displayTime, type Notice } from '../phase02/model';
import { DataState, useBusinessData } from '../business/model';
import { caseKinds, caseStates, groups, type ReviewerCase, type ReviewerProfile } from './model';

export function NoticeLink({notice:n}:{notice:Notice}){
 const to=n.kind.startsWith('reward_')?'/my/redemptions?id='+encodeURIComponent(n.subject):
   n.kind==='reviewer_reply'?'/my/support?case='+n.subject:
   n.kind==='level_up'||n.kind==='achievement'?'/my/stats':n.kind==='stamps_awarded'||n.kind==='stamps_adjusted'?'/my/stamps':
   n.kind==='sticker_awarded'?'/my/stickerbook':n.kind.startsWith('bookmark_')?'/experiences/'+n.subject:n.application_id?'/my/experiences/'+n.application_id:n.kind==='announcement'?'/my/notifications?group=announcements':'/my/experiences';
 return <Link to={to}>{n.message}</Link>;
}
export function Notifications({enabled,profile,query,revision,refresh}:{enabled:boolean;profile:ReviewerProfile;query:URLSearchParams;revision:number;refresh:()=>void}){
 const group=query.get('group')||'all',campaign=query.get('campaign'),after=query.get('after');
 const scope=new URLSearchParams({group});
 if(campaign!==null)scope.set('campaign',campaign);
 const params=new URLSearchParams(scope);
 if(after)params.set('after',after);
 params.set('paged','1');
 const data=useBusinessData<{rows:Notice[];next:string|null}>('/reviewer/inbox?'+params,revision);
 const names={all:'전체',unread:'읽지 않음',...groups};
 return <><h1>리뷰어 알림</h1><div className="rv-tags">{Object.entries(names).map(([tag,name])=><Link key={tag}
   to={'/my/notifications?group='+tag+(campaign?'&campaign='+encodeURIComponent(campaign):'')} aria-current={(group||'all')===tag?'page':undefined}>{name}</Link>)}
   {campaign&&<Link to="/my/notifications">전체 캠페인 알림</Link>}</div>
  {after&&<p><Link to={'/my/notifications?'+scope}>최신 알림</Link></p>}
  <DataState state={data} retry={refresh}>{({rows:filtered,next})=>{
   return <>
     {filtered.some(n=>!n.read_at)&&<ActionForm button={group==='all'&&!campaign?'모두 읽음':'선택한 범위 모두 읽음'}
       run={()=>api('/reviewer/inbox/read-all',{group,campaign})} onDone={refresh}>{null}</ActionForm>}
     {!filtered.length&&<p className="rv-empty">표시할 알림이 없어요.</p>}
     <ul className="rv-list">{filtered.map(n=><li key={n.id}><NoticeLink notice={n}/> <small>{displayTime(n.created_at)} · {n.read_at?'읽음':'새 알림'}</small>
       {!n.read_at&&<ActionForm button="읽음" run={()=>api('/me/notifications/'+n.id+'/read',{})} onDone={refresh}>{null}</ActionForm>}
     </li>)}</ul>
     {next&&<Link className="btn btn-sm" to={'/my/notifications?'+scope+'&after='+next}>이전 알림</Link>}
   </>;
  }}</DataState>
  <section className="card p2-panel"><h2>알림 수신 설정</h2>{!enabled?<p className="notice warn">활동 알림이 모두 꺼져 있어요. <Link to="/account">계정 설정</Link>에서 켜면 아래 선택이 적용돼요.</p>:
      <p>리뷰 마감·보완과 운영자 답변은 아래 선택과 관계없이 표시돼요.</p>}
    <p className="ac-note">보상과 업적에는 스탬프, 스티커, 교환·환급과 쿠폰 사용 안내가 포함돼요. 선택을 해제하면 새 알림과 발송 대기 중인 안내 메일이 중지돼요. 마케팅 수신 설정은 별도예요.</p>
    <ActionForm button="수신 설정 저장" run={f=>api('/reviewer/inbox/preferences',{muted:Object.keys(groups).filter(key=>!f.getAll('enabled').includes(key))},'PATCH')} onDone={refresh}>
      <div className="rv-checks">{Object.entries(groups).map(([key,name])=><label key={key}>
        <input type="checkbox" name="enabled" value={key} defaultChecked={!profile.muted.includes(key)}/> {name}</label>)}</div>
    </ActionForm>
  </section></>;
}
export function Support({query,revision,refresh}:{query:URLSearchParams;revision:number;refresh:()=>void}){
 const data=useBusinessData<ReviewerCase[]>('/reviewer/support',revision);
 return <><h1>고객지원</h1><section className="card p2-panel"><h2>운영자 문의 접수</h2>
    {query.has('application')&&<p>선택한 체험단 신청에 연결된 문의예요.</p>}
    <ActionForm button="문의 보내기" run={f=>api('/reviewer/support',{...Object.fromEntries(f),application_id:query.get('application'),campaign_id:query.get('campaign')})} onDone={refresh}>
     <Select label="문의 유형" name="kind" options={caseKinds} value={query.get('kind')??'application'}/>
     <Field label="제목" name="subject" required/><Area label="문의 내용" name="message" required/>
    </ActionForm>
  </section><h2>문의 내역</h2><DataState state={data} retry={refresh}>{rows=>rows.length?rows.map(item=><details className="card p2-panel" key={item.id}
   open={query.get('case')===item.id||undefined}>
    <summary>{item.subject} · {caseStates[item.state as keyof typeof caseStates]}</summary>
    <p>{item.title} · {displayTime(item.created_at)}</p><p>{item.message}</p>
    {item.replies.map((r,i)=><blockquote key={i}>{r.reviewer?'내 추가 내용':'운영자 답변'} · {r.message}<br/>{displayTime(r.created_at)}</blockquote>)}
    {item.state!=='resolved'&&<ActionForm button="추가 내용 보내기" run={f=>api('/reviewer/support/'+item.id+'/reply',{message:f.get('message')})} onDone={refresh}>
      <Area label="추가 내용" name="message" required/>
    </ActionForm>}
  </details>):<p className="rv-empty">문의 내역이 없어요.</p>}</DataState></>;
}
