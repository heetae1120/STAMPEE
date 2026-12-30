import { SectionMenu } from '../components/SectionMenu';

import { AuthNav } from '../auth/navigation';
import { useContext, useState } from 'react';
import { Link } from '../router';
import { categories, channels, displayTime, kinds, type Activity, type Notice } from '../phase02/model';
import { DataState, percent, useBusinessData } from '../business/model';
import { STICKERS } from '../data/catalog';
import { StickerBook, type BookSlot } from '../components/StickerBook';
import { LedgerList } from '../phase02/Manage';
import { Mascot } from '../art/Mascot';
import MediaConnect from './MediaConnect';
import Membership from './Membership';
import Profile, { Avatar } from './Profile';
import Calendar from './Calendar';
import { ActivityDetail, ActivityList } from './Activity';
import { BookmarkPage, Recommendations } from './Discovery';
import { NoticeLink, Notifications, Support } from './Inbox';
import { ReviewerAnalytics } from './Analytics';
import { RewardDetail, RewardShop, Redemptions } from './Rewards';
import { reviewTime, stage, type ReviewerData, type SavedCampaign, type Stats as StatsData } from './model';
import { Panel, Stat, Stats, StateView, Status, Progress } from '../components/system';
import { StampGrant } from './StampGrant';

const pages=[['/my','개요'],['/my/membership','멤버십'],['/my/media','미디어 연결'],['/my/experiences','나의 체험단'],['/my/calendar','캘린더'],['/my/bookmarks','찜'],['/my/reviews','리뷰 미션'],['/my/stamps','스탬프 원장'],['/my/stickerbook','스티커북'],
 ['/rewards','리워드샵'],['/my/redemptions','교환 내역'],['/my/stats','활동 통계'],['/my/notifications','알림'],['/my/profile','프로필'],['/my/support','고객지원']];
const rules={completed:'완료 활동',approved:'승인 리뷰',mission:'미션 이행률',onTime:'기한 준수율',issues:'미이행 기록 기준'};
const categoryName=(key:string)=>key==='special'?'특별':categories[key as keyof typeof categories]??({home:'홈·인테리어',tech:'테크',kids:'키즈',sports:'스포츠',local:'지역',travel:'여행'}[key]??key);
function Next({data}:{data:ReviewerData}){
 const next=data.growth.next;
 if(!next)return <p>현재 가장 높은 활동 등급이에요.</p>;
 return <p>다음 등급 {next.name} · {Object.entries(next.missing).filter(([,value])=>value>0).map(([key,value])=>
   rules[key as keyof typeof rules]+' '+(Number.isInteger(value)?value:value.toFixed(1))+(key==='mission'||key==='onTime'?'%p':'건')).join(' · ')}</p>;
}
function MetricGroups({stats:s}:{stats:StatsData}){
 return <><Stats label="활동 지표">
   <Stat label="체험단 신청" value={s.applications}/><Stat label="선정" value={s.selected}/><Stat label="활동 완료" value={s.completed}/>
   <Stat label="미션 이행률" value={percent(s.missionRate)}/><Stat label="기한 준수율" value={percent(s.onTimeRate)}/>
   <Stat kind="stamp" label="획득 스탬프" value={s.stamps}/><Stat kind="sticker" label="획득 스티커" value={s.stickers}/>
  </Stats>
  <p className="rv-help">미션 이행률은 유효 제출의 체크 수를 필수 미션 수로 나눈 값이에요. 기한 준수율은 승인 활동 중 첫 제출이 기한 안인 비율이에요.</p>
  <div className="rv-tiles">{([['월별 활동',s.byMonth,(v:string)=>v],['카테고리별',s.byCategory,categoryName],
    ['채널별',s.byChannel,(v:string)=>channels[v as keyof typeof channels]],['체험 방식별',s.byKind,(v:string)=>kinds[v as keyof typeof kinds]]] as const)
    .map(([title,counts,name])=>{const total=Object.values(counts).reduce((a,b)=>a+b,0);
     return <Panel key={title} title={title}>
      {total?<div className="rv-bars">{Object.entries(counts).sort(([a],[b])=>b.localeCompare(a)).map(([key,value])=><Progress key={key} label={name(key)} value={value} max={total}/>)}</div>
       :<p className="rv-empty">아직 완료한 활동이 없어요.</p>}
     </Panel>;})}</div>
 </>;
}
function StatsPage({data,query}:{data:ReviewerData;query:URLSearchParams}){
 const {stats:s,growth:g,profile:p}=data;
 return <><h1>활동 통계와 포트폴리오</h1><p>이 화면은 내 활동 기록이에요. 프로필 공개 범위는 <Link to="/my/profile">프로필 설정</Link>에서 바꿀 수 있어요.</p>
   <section className="ui-panel"><h2>{p.nickname} · LV.{g.rank.level} {g.rank.name}</h2><p>{g.rank.benefits}</p><Next data={data}/>
     <details><summary>등급 기준과 변경 이력</summary><ul>{g.levels.map(l=><li key={l.level}>
       LV.{l.level} {l.name} · 완료 {l.completed}회 · 승인 {l.approved}회 · 미션 {l.mission}% · 기한 준수 {l.on_time}% · 미이행 최대 {l.max_issues}건
     </li>)}</ul>{g.history.length?<ul>{g.history.map(h=><li key={h.id}>{displayTime(h.changed_at)} · LV.{h.old_level} → LV.{h.new_level}</li>)}</ul>:<p>아직 등급 변경 이력이 없어요.</p>}</details>
   </section>
   <MetricGroups stats={s}/>
   <ReviewerAnalytics query={query}/>
   <section className="rv-section"><h2>승인 콘텐츠와 참여 브랜드</h2>{s.completedRows.length?<ul className="rv-list">{s.completedRows.map(c=><li key={c.id}>
     <strong>{c.title}</strong><p>{c.brand} · {categoryName(c.category)} · {kinds[c.kind]} · {channels[c.channel as keyof typeof channels]} · {displayTime(c.date)}</p>
     {c.links.map((url,i)=><a key={i} href={url} target="_blank" rel="noopener noreferrer">콘텐츠 {i+1} 열기 </a>)}
   </li>)}</ul>:<p className="rv-empty">승인된 콘텐츠가 없어요.</p>}</section>
   <section className="rv-section"><h2>활동 업적</h2><div className="rv-tiles">{g.achievements.map(b=><article key={b.id} className="ui-panel rv-badge" data-done={b.awarded_at?'':undefined}>
     {b.image&&<img className="rv-avatar" src={b.image} alt="" referrerPolicy="no-referrer"/>}
     <Status tone={b.awarded_at?'ok':'neutral'}>{b.awarded_at?'획득 완료':'도전 중'}</Status><h3>{b.name}</h3><p>{b.description}</p>
     {b.awarded_at?<p className="rv-help">{displayTime(b.awarded_at)} 획득</p>:<Progress label="진행" value={Math.min(b.progress,b.threshold)} max={b.threshold} kind="ok"/>}
   </article>)}</div></section>
 </>;
}
function Stickers({data}:{data:Activity}){
 const [category,setCategory]=useState(''), [mode,setMode]=useState('all'),[pick,setPick]=useState<BookSlot>();
 const record=new Map(data.stickers.map(x=>[x.sticker_id,x]));
 const groups=[...new Set(STICKERS.map(def=>def.category))];
 const palette=['#FFDCA4','#F9C9CF','#DACAF6','#BCDCCB','#CFE5F6'];
 const now=Date.now();
 const selectedCampaign=pick?record.get(pick.def.id)?.campaign_id:null;
 const selectedApplication=data.applications.find(a=>a.campaign_id===selectedCampaign);
 const sourceLink=selectedApplication?'/my/experiences/'+selectedApplication.id:selectedCampaign?'/experiences/'+selectedCampaign:null;
 const pages=groups.filter(key=>!category||category===key).flatMap((key,i)=>{
   const visible=STICKERS.filter(def=>def.category===key&&(mode==='all'||record.has(def.id)===(mode==='owned')));
   return Array.from({length:Math.ceil(visible.length/6)},(_,page)=>({key:key+page,title:categoryName(key),en:'',color:palette[i%palette.length],
     slots:visible.slice(page*6,page*6+6).map(def=>{const date=record.get(def.id)?.awarded_at;return {def,acquiredAt:date,fresh:!!date&&now-Date.parse(date)<604800000};})}));
 });
 return <><h1>나의 스티커북</h1><p>전체 수집 {record.size}/{STICKERS.length}장 · {percent(record.size/STICKERS.length)}</p>
   <div className="rv-filters"><label>스티커 읽기<select value={mode} onChange={e=>{setMode(e.target.value);setPick(undefined);}}><option value="all">전체 도감</option><option value="owned">획득</option><option value="missing">미획득</option></select></label>
    <label>카테고리<select value={category} onChange={e=>{setCategory(e.target.value);setPick(undefined);}}><option value="">전체</option>
      {groups.map(g=><option key={g} value={g}>{categoryName(g)} · {STICKERS.filter(def=>def.category===g&&record.has(def.id)).length}/{STICKERS.filter(def=>def.category===g).length}</option>)}</select></label></div>
   {pages.length?<StickerBook key={category+mode} pages={pages} onPick={setPick}/>:<p className="rv-empty">선택한 조건의 스티커가 없어요.</p>}
   {pick&&<section className="card p2-panel" aria-live="polite"><h2>{pick.def.name}</h2><p>{pick.def.rule}</p>
     {pick.acquiredAt&&<p>획득일 {displayTime(pick.acquiredAt)} {sourceLink&&<>· <Link to={sourceLink}>관련 체험단</Link></>}</p>}</section>}
 </>;
}
// Stage → status tone. Colour is never the only signal: the stage text is always shown.
const stageTone=(name:string)=>name==='리뷰 보완 요청'?'warn':name==='리뷰 작성 대기'?'grape':name==='선정 완료'?'ok':'info';
function Dashboard({data,account,revision,refresh}:{data:ReviewerData;account?:string;revision:number;refresh:()=>void}){
 const notices=useBusinessData<Notice[]>('/reviewer/inbox',revision);
 const saved=useBusinessData<SavedCampaign[]>('/reviewer/bookmarks',revision);
 const urgent=data.applications.filter(a=>['리뷰 보완 요청','리뷰 작성 대기','선정 완료','체험 예정','체험 진행'].includes(stage(a)))
   .sort((a,b)=>Date.parse(a.review_due??'')-Date.parse(b.review_due??''));
 return <>
   {account&&<StampGrant account={account} ledger={data.ledger} stickers={data.stickers} balance={data.balance}/>}
   <header className="rv-profile"><Avatar name={data.profile.nickname} src={data.profile.avatar}/>
    <div><h1>{data.profile.nickname}님의 활동</h1><p>LV.{data.growth.rank.level} {data.growth.rank.name}</p><Next data={data}/></div>
    <Mascot pose="flag" size={76}/></header>
   <Membership compact profile={data.profile} revision={revision} refresh={refresh}/>
   <nav aria-label="나의 활동 바로가기" className="rv-actions">
    <Link to="/my/experiences">신청과 선정</Link><Link to="/my/reviews">리뷰 작성</Link><Link to="/my/calendar">마감 일정</Link><Link to="/rewards">리워드샵</Link>
   </nav>
   <Stats label="나의 모험 요약">
    <Stat kind="stamp" label="사용 가능 스탬프" value={data.balance} note="적립·사용 내역" to="/my/stamps"/>
    <Stat kind="sticker" label="모은 스티커" value={data.stickers.length} note={'도감 '+STICKERS.length+'장 중'} to="/my/stickerbook"/>
    <Stat label="완료한 체험" value={data.stats.completed} note="활동 통계" to="/my/stats"/>
    <Stat label="진행 중인 할 일" value={urgent.length} note="체험·리뷰 단계" to="/my/experiences"/>
   </Stats>
   <div className="rv-dash">
    <Panel title="지금 할 일" action={<Link to="/my/calendar">활동 캘린더</Link>}>
     {urgent.length?<ul className="ui-rows">{urgent.map(a=><li key={a.id}>
       <span className="ui-row-main"><Link to={'/my/experiences/'+a.id}>{a.title}</Link>
        <span className="ui-row-meta">{reviewTime(a)&&<strong className="rv-due">{reviewTime(a)} · </strong>}{a.scheduled_at?'방문 '+displayTime(a.scheduled_at):a.review_due?'리뷰 마감 '+displayTime(a.review_due):kinds[a.kind as keyof typeof kinds]}</span></span>
       <Status tone={stageTone(stage(a))}>{stage(a)}</Status></li>)}</ul>
      :<StateView compact level={3} title="지금 처리할 체험이 없어요" actions={<Link className="btn btn-sm" to="/experiences">체험단 찾기</Link>}>선정되거나 리뷰 보완 요청이 오면 여기에 모아 보여 드려요.</StateView>}
    </Panel>
    <Panel title="새 알림" action={<Link to="/my/notifications">전체 알림</Link>}>
     <DataState state={notices} retry={refresh}>{rows=>{const unread=rows.filter(n=>!n.read_at).slice(0,4);
       return unread.length?<ul className="ui-rows">{unread.map(n=><li key={n.id}><span className="ui-row-main"><NoticeLink notice={n}/>
         <span className="ui-row-meta">{displayTime(n.created_at)}</span></span></li>)}</ul>:<p className="rv-empty">새 알림이 없어요.</p>;}}</DataState>
    </Panel>
   </div>
   <section className="rv-section"><h2>나의 체험단</h2><ActivityList rows={data.applications}/></section>
   <Recommendations saved={saved.data?new Set(saved.data.map(x=>x.id)):undefined} revision={revision} refresh={refresh}/>
 </>;
}
function StampsPage({data,account}:{data:ReviewerData;account?:string}){
 const totals=data.stampTotals;
 return <>
  {account&&<StampGrant account={account} ledger={data.ledger} stickers={data.stickers} balance={data.balance}/>}
  <h1>스탬프 원장</h1>
  <p>리뷰 미션이 승인되면 스탬프가 적립되고, 리워드샵에서 상품으로 교환할 수 있어요. 스탬프는 현금으로 바꾸거나 다른 사람에게 보낼 수 없어요.</p>
  <Stats label="스탬프 요약">
   <Stat kind="stamp" label="사용 가능" value={data.balance}/>
   <Stat label="리뷰 승인 적립" value={totals.earn}/>
   <Stat label="교환 차감" value={Math.abs(totals.spend)} to="/my/redemptions"/>
   <Stat label="취소·반려 환급" value={totals.refund}/>
   <Stat label="운영 보정" value={totals.adjust+totals.legacy_adjust}/>
  </Stats>
  <Panel title="적립·사용 내역" action={<Link to="/rewards">리워드샵</Link>}>
   {data.ledger.length?<LedgerList rows={data.ledger}/>:<p className="rv-empty">아직 스탬프 기록이 없어요. 리뷰 미션이 승인되면 여기에 쌓여요.</p>}
  </Panel>
 </>;
}
export default function Workspace({path,query,revision,refresh,account}:{path:string;query:URLSearchParams;revision:number;refresh:()=>void;account?:string}){
 const trial=useContext(AuthNav)?.trialCampaigns;
 const dashboard=useBusinessData<ReviewerData>('/reviewer/dashboard',revision);
 const id=path.startsWith('/my/experiences/')?path.split('/')[3]:null;
 const current=id?'/my/experiences':path.startsWith('/rewards/')?'/rewards':path;
 return <div className="rv-workspace">
   {trial&&<aside className="trial-entryway">
     <div><strong>비공개 체험단 테스트</strong><p>같은 카카오로 등록한 브랜드의 모집글에 신청할 수 있어요.</p></div>
     <Link className="btn btn-primary" to="/my/trial">테스트 모집 보기 · 신청</Link>
   </aside>}
   <SectionMenu className="rv-nav" label="나의 활동" current={pages.find(([url])=>url===current)?.[1]}>
     {pages.map(([url,name])=><Link to={url} key={url} aria-current={current===url?'page':undefined}>{name}</Link>)}
   </SectionMenu>
   {id?<ActivityDetail key={id} id={id} revision={revision} refresh={refresh}/>:
   path==='/my/calendar'?<Calendar query={query} revision={revision} refresh={refresh}/>:
   path==='/my/bookmarks'?<BookmarkPage query={query} revision={revision} refresh={refresh}/>:
   path==='/my/support'?<Support query={query} revision={revision} refresh={refresh}/>:
   path==='/rewards'?<RewardShop revision={revision} refresh={refresh}/>:
   path.startsWith('/rewards/')?<RewardDetail id={path.split('/')[2]} revision={revision} refresh={refresh}/>:
   path==='/my/redemptions'?<Redemptions query={query} revision={revision} refresh={refresh}/>:
   <DataState state={dashboard} retry={refresh}>{data=>{
     if(path==='/my/membership')return <Membership profile={data.profile} revision={revision} refresh={refresh}/>;
     if(path==='/my/media')return <><h1>나의 미디어</h1><MediaConnect profile={data.profile} refresh={refresh}/>
       <div className="rv-actions"><Link to="/my/membership">프리미어 심사 신청 →</Link><Link to="/my/profile">상세 프로필 관리</Link></div></>;
     if(path==='/my/profile')return <Profile profile={data.profile} refresh={refresh}/>;
     if(path==='/my/stats')return <StatsPage data={data} query={query}/>;
     if(path==='/my/notifications')return <Notifications enabled={data.notificationsEnabled} query={query} revision={revision} refresh={refresh} profile={data.profile}/>;
     if(path==='/my/stickerbook')return <Stickers data={data}/>;
     if(path==='/my/stamps')return <StampsPage data={data} account={account}/>;
     if(path==='/my/experiences'||path==='/my/reviews')return <><h1>{path==='/my/reviews'?'나의 리뷰 미션':'나의 체험단'}</h1><ActivityList rows={
       path==='/my/reviews'?data.applications.filter(a=>a.experience_state==='completed'||a.review_status):data.applications} current={query.get('status')??''} listPath={path}/></>;
     return <Dashboard data={data} account={account} revision={revision} refresh={refresh}/>;
   }}</DataState>}
 </div>;
}
