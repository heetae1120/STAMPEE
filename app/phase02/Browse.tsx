import { buildingAddress } from '../map/address';
import { CampaignCalendar } from '../components/CampaignCalendar';
import { Related } from '../components/Related';
import {VisitAtlas} from './VisitAtlas';
import {VisitControls,VisitList,previewEnabled} from './VisitPreview';
import {filterVisits,pin,visitId,visitLink,type Visit} from './visits';
import {Disclosure} from '../compliance/Campaign';

import type { ReviewerProfile } from '../reviewer/model';
import { DataState, useBusinessData } from '../business/model';
import { BookmarkButton } from '../reviewer/Discovery';
import { useEffect,useMemo,useState } from 'react';
import { Link,useLocation,navigate } from '../router';
import { Sticker } from '../art/Sticker';
import { CATEGORIES, STICKERS } from '../data/catalog';
import { StampIcon } from '../components/ui';
import { StateView } from '../components/system';
import { CampaignPhoto, ServerCampaignCard } from './CampaignCard';
import { ISLAND_SERVER } from './islands';
import { NaverExperienceMap } from '../components/map/NaverExperienceMap';
import type { MapItem } from '../api/demo';
import { ActionForm,Area,Field,Select } from './forms';
import { api, label, channels, premierNames, kinds, categories, timing, timeKeys, localTime, displayTime, type Actor,type Campaign,type ChannelKey } from './model';

// Why the application form is or is not shown. Every date comes from the campaign record.
function StateNote({c}:{c:Campaign}){
 if(c.application?.status==='cancelled')return <p className="notice info">이미 신청한 체험단에서 신청을 취소했어요. 같은 공고에 다시 신청할 수 없어요.</p>;
 if(c.application)return <p className="notice ok">이미 신청한 체험단이에요 · {label(c.application.status)}. 진행 상황은 마이페이지에서 확인해요.</p>;
 if(c.applicationBlock)return <p className="notice warn">{c.applicationBlock}</p>;
 if(c.state==='open')return <p className="notice info">모집 중 · {displayTime(c.recruit_end)}에 모집이 끝나요.</p>;
 if(c.state==='scheduled')return <p className="notice info">모집 예정 · {displayTime(c.recruit_start)}부터 신청할 수 있어요.</p>;
 return <p className="notice warn"><span>{label(c.state)} · 신청을 받지 않는 체험단이에요. <Link to="/experiences?state=open">모집 중인 체험단 보기</Link></span></p>;
}

// Mobile shortcut to the form. Hidden once the form itself is on screen, so one primary button shows at a time.
function ApplyJump(){
 const [hidden,setHidden]=useState(false);
 useEffect(()=>{
  const form=document.getElementById('application-form');
  if(!form||!('IntersectionObserver' in window))return;
  const io=new IntersectionObserver(([e])=>setHidden(e.isIntersecting));io.observe(form);return()=>io.disconnect();
 },[]);
 return <div className="p2-apply" hidden={hidden}><button type="button" className="btn btn-primary btn-block" onClick={()=>{
   const form=document.getElementById('application-form');
   form?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
   form?.querySelector<HTMLElement>('select,input:not([type=hidden]),textarea,a')?.focus({preventScroll:true});
 }}>체험단 신청하기</button></div>;
}

// Read the member's links only in the signed-in application form. Never add them to a public campaign.
function ApplicationChannels({options}:{options:ChannelKey[]}){
 const [channel,setChannel]=useState(options[0]);
 const [url,setUrl]=useState('');
 const [profile,setProfile]=useState<ReviewerProfile>();
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
   const controller=new AbortController();
   api<ReviewerProfile>('/reviewer/profile',undefined,'GET',controller.signal)
     .then(setProfile).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
   return ()=>controller.abort();
 },[]);
 const links=profile?.links.filter(link=>link.type===channel)??[];
 const saved=links.find(link=>link.url===url);
 return <>
   <Select label="콘텐츠 채널" name="channel" options={Object.fromEntries(options.map(k=>[k,channels[k]]))}
     onChange={value=>{setChannel(value as ChannelKey);setUrl('');}}/>
   {links.length>0&&<label>내 프로필에서 채널 선택
     <select value={saved?.url??''} onChange={e=>setUrl(e.target.value)}>
       <option value="">직접 입력</option>
       {links.map(link=><option key={link.url} value={link.url}>{link.name} · {link.url}</option>)}
     </select>
   </label>}
   {saved&&profile?.revision&&<input type="hidden" name="profileRevision" value={profile.revision}/>}
   {failed&&<p role="status">저장한 채널을 불러오지 못했어요. 주소를 직접 입력할 수 있어요.</p>}
   <label>채널 HTTPS 주소<input name="channelUrl" type="url" required value={url} onChange={e=>setUrl(e.target.value)}/></label>
   {__HOSTED__&&<p>최종 선정되면 신청한 채널 주소와 메시지, 제작 계획이 담당 브랜드에 전달돼요. 등록한 채널은 소유 인증을 거치지 않았어요.</p>}
 </>;
}

function ReviewerApplication({c,reload}:{c:Campaign;reload:()=>void}){
 const premier=c.details.premierChannel;
 const [revision,retry]=useState(0);
 const state=useBusinessData<{premier:{channel:string;status:string;url:string}[]}>(premier?'/reviewer/membership':'',revision);
 function form(approvedUrl?:string){
   return <>
    <ApplyJump/>
    <section id="application-form" className="card p2-panel">
    <h2>체험단 신청</h2>
    <ActionForm button="신청 제출" onDone={reload} run={f=>api('/campaigns/'+c.id+'/applications',{...Object.fromEntries(f),agree:f.has('agree'),share:f.has('share')})}>
     {premier&&approvedUrl?<><input type="hidden" name="channel" value={premier}/>
       <label>{premierNames[premier]} 승인 채널<input type="url" name="channelUrl" readOnly value={approvedUrl}/></label>
       <p>최종 선정되면 이 채널 주소와 신청 메시지, 제작 계획이 담당 브랜드에 전달돼요.</p></>:<ApplicationChannels options={c.channels}/>}
     <Area label="신청 메시지" name="message" required/><Area label="콘텐츠 제작 계획" name="plan" required/>
     {c.kind==='visit'&&<Field label="방문 가능 일정" name="availability" required/>}
     {c.sharing&&<section aria-label="신청 정보 제공 안내">
      <h3>신청 정보를 받는 브랜드 · {c.sharing.recipient}</h3>
      <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{c.sharing.body}</p>
      <input type="hidden" name="sharingReceipt" value={c.sharing.receipt}/>
      <label><input type="checkbox" name="share" required/> [필수] {c.sharing.recipient}에 신청 정보를 제공하는 데 동의해요.</label>
     </section>}
     <label><input type="checkbox" name="agree" required/> 신청 조건과 운영 안내를 확인했어요</label>
    </ActionForm>
    </section>
   </>;
 }
 if(!premier)return form();
 return <DataState state={state} retry={()=>retry(n=>n+1)} rows={1}>{data=>{
   const approved=data.premier.find(p=>p.channel===premier&&p.status==='approved');
   return approved?.url?form(approved.url):<p className="notice info"><span>{premierNames[premier]} 승인 후 신청할 수 있어요.{' '}
    <Link to="/my/membership">내 프리미어 자격 확인</Link></span></p>;
 }}</DataState>;
}

export function CampaignDetails({c,actor,reload,bookmarked}:{c:Campaign;actor?:Actor;reload:()=>void;bookmarked?:boolean}){
 const d=c.details, visit=d.visit, delivery=d.delivery;
 const sticker=STICKERS.find(s=>s.id===c.sticker_id);
 const checks=[...d.eligibility,...d.conditions,...d.notices];
 const canApply=c.state==='open'&&!c.application&&!c.applicationBlock;
 return <article className="p2-detail">
  {d.premierChannel?<Link to="/experiences?view=premier">← 프리미어 캠페인</Link>:<Link to="/experiences">← 체험단 목록</Link>}
  <header className="p2-detail-head">
   <div className="p2-detail-photo"><CampaignPhoto c={c} alt={c.title} size={96}/></div>
   <div>
    <p className="eyebrow">{d.brand} · {kinds[c.kind]}</p><h1 className="h1">{c.title}</h1>
    {d.premierChannel&&<p><span className="badge badge-grape">{premierNames[d.premierChannel]} 전용</span></p>}
    <p>{label(c.state)} · 신청 {c.applicants??0}명 / 모집 {c.quota}명{c.application?' · '+label(c.application.status):''}</p>
    <p className="p2-offer"><strong>{d.offer||d.benefit}</strong><span>신청 마감 · {displayTime(c.recruit_end)}</span></p>
    <StateNote c={c}/>
    {canApply&&<p>신청은 무료예요. 신청자 수가 정원을 넘어도 마감 전까지 신청할 수 있어요.</p>}
    {bookmarked!==undefined&&<BookmarkButton key={c.id} id={c.id} saved={bookmarked} reload={reload}/>}
   </div>
  </header>
  <div className="p2-grid">
    <section className="card p2-panel"><h2>제공 상품과 혜택</h2>{d.offer&&<p>{d.offer}</p>}{d.benefit&&<p>{d.benefit}</p>}
    <p className="p2-reward"><StampIcon size={20}/> 스탬프 <b className="num">{c.stamps}</b>개 {sticker&&<>· {sticker.name} 스티커 <Sticker art={sticker.art} size={32}/></>}</p></section>
    <section className="card p2-panel"><h2>진행 일정</h2><dl className="p2-facts">{timeKeys.map(k=><div key={k}><dt>{timing[k]}</dt><dd>{displayTime(c[k])}</dd></div>)}</dl>
      <CampaignCalendar key={c.id} schedule={{
        start:localTime(c.recruit_start).slice(0,10), end:localTime(c.recruit_end).slice(0,10),
        announce:localTime(c.announce_at).slice(0,10), due:localTime(c.review_due).slice(0,10),
        visitStart:localTime(c.experience_start).slice(0,10), visitEnd:localTime(c.experience_end).slice(0,10),
        excluded:visit?.excludedDays,
      }}/>
    </section>
    {visit&&<section className="card p2-panel"><h2>방문 안내</h2><p>{d.venue} · {visit.address}</p>
    <p>{visit.hours} · {visit.reservation?'예약 필요':'예약 불필요'} · 동반 {visit.companions}명까지</p>
    {visit.excludedDays.length>0&&<p>방문 불가 요일 {visit.excludedDays.map(i=>'일월화수목금토'[i]).join(', ')}</p>}
    {(visit.menu||visit.extraCost)&&<p>{[visit.menu,visit.extraCost&&'추가 비용 '+visit.extraCost].filter(Boolean).join(' · ')}</p>}
    {(visit.naverUrl||c.mapEligible)&&<a href={visit.naverUrl||'https://map.naver.com/p/search/'+encodeURIComponent(buildingAddress(visit.address))} target="_blank" rel="noreferrer">네이버 지도 열기<span className="sr-only"> (새 창)</span></a>}</section>}
    {delivery&&<section className="card p2-panel"><h2>배송 안내</h2><p>{delivery.method} · 예정 {displayTime(delivery.expectedAt)}</p><p>배송비 부담 {delivery.feePayer==='brand'?'브랜드':'리뷰어'}</p>{delivery.options.length>0&&<p>{delivery.options.join(' · ')}</p>}</section>}
    <section className="card p2-panel"><h2>리뷰 미션</h2><Disclosure item={c}/>{d.mission.length>0&&<ul>{d.mission.map(m=><li key={m}>{m}</li>)}</ul>}
      <p>채널 {d.premierChannel?channels[d.premierChannel]:c.channels.map(x=>channels[x]).join(' · ')}</p>{d.keywords.length>0&&<p>필수 키워드 {d.keywords.join(' · ')}</p>}</section>
    {checks.length>0&&<section className="card p2-panel"><h2>신청 전 확인</h2><ul>{checks.map((s,i)=><li key={i}>{s}</li>)}</ul></section>}
  </div>
  {d.gallery.length>0&&<div className="p2-grid">{d.gallery.map(src=><img className="p2-image" key={src} src={src} alt={c.title+' 상세'} loading="lazy" referrerPolicy="no-referrer"/>)}</div>}
  {c.application?<Link className="btn" to={c.application.id?"/my/experiences/"+c.application.id:"/my/experiences"}>내 신청 확인</Link>:
   canApply&&(actor?.role==='reviewer'?<ReviewerApplication key={actor.id+':'+c.id+':'+(c.sharing?.receipt??'')} c={c} reload={reload}/>:<>
    <ApplyJump/>
    <section id="application-form" className="card p2-panel">
      <h2>체험단 신청</h2>
      {__HOSTED__&&actor?<p>체험단 계정에서만 신청할 수 있어요. 해당 계정으로 로그인해 주세요.</p>:__HOSTED__?(document.querySelector('meta[name="stampy-auth"]')?<a className="btn" href={'/login?next='+encodeURIComponent(location.pathname)}>로그인 후 신청</a>:<p>로그인 서비스 준비 중이에요.</p>):<Link to="/campaign-ops">신청에 사용할 개발 리뷰어를 선택해 주세요</Link>}
    </section>
   </>)}
  {c.related && <Related key={c.id} items={c.related}/>}
 </article>;
}

const kindNames:Record<string,string>=kinds, channelNames:Record<string,string>=channels, categoryNames:Record<string,string>=categories;
const stateNames:Record<string,string>={open:'모집 중',scheduled:'모집 예정',closed:'모집 마감'};
const windowNames:Record<string,string>={new:'신규 7일',today:'오늘 마감',soon:'72시간 이내 마감'};
const eligibilityNames:Record<string,string>={newcomer:'별도 자격 제한 없음',specified:'별도 조건 있음'};
const sortNames:Record<string,string>={latest:'최신 등록순',deadline:'마감 임박순',popular:'신청자 많은 순',stamps:'스탬프 많은 순',distance:'거리순',start:'모집 시작일순'};
const dayNames='일월화수목금토';
// Fields behind "상세 필터". Search, category, kind and sort stay in view.
const advanced=['state','window','minStamps','eligibility','day','sticker','premier'];
const premierOptions:Record<string,string>={all:'프리미어 전체',...premierNames};

/** A category value is one server key or an island's comma list; show the island name for the list. */
function categoryText(value:string){
 const island=CATEGORIES.find(x=>ISLAND_SERVER[x.id].length>1&&ISLAND_SERVER[x.id].join(',')===value);
 return island?island.island:value.split(',').map(k=>categoryNames[k]??k).join('·');
}
function chipText(key:string,value:string){
 const text={q:'검색 “'+value+'”',kind:kindNames[value],channel:channelNames[value],category:categoryText(value),state:stateNames[value],window:windowNames[value],
  region:'지역 '+value,minStamps:'스탬프 '+value+'개 이상',eligibility:eligibilityNames[value],day:dayNames[Number(value)]+'요일 방문',
  sticker:STICKERS.find(x=>x.id===value)?.name+' 스티커',sort:sortNames[value],premier:premierOptions[value],lat:'',lng:''}[key];
 return text??value;
}

export function CampaignFilters({query}:{query:URLSearchParams}){
 const {path}=useLocation();
 const [geoError,setGeoError]=useState('');
 const update=(params:URLSearchParams)=>navigate(path+(params.size?'?'+params:''),{keepScroll:true});
 const shortcuts=[['전체',''],['모집 중','state=open'],['프리미어','view=premier'],['맞춤 추천','view=recommended'],['내 주변','view=map&sort=distance'],['오늘 마감','window=today'],['마감 임박','window=soon'],['신규 등록','window=new'],['모집 예정','state=scheduled'],['신규 참여 가능','eligibility=newcomer']];
 if(previewEnabled)shortcuts.splice(1,0,['오프라인 체험단','kind=visit']);
 const current=query.toString();
 const active=[...query].filter(([k])=>!['view','lat','lng','visitPage','reviews'].includes(k));
 const openAdvanced=advanced.some(k=>query.has(k));
 const category=query.get('category')??'';
 const without=(key:string)=>{const p=new URLSearchParams(query);p.delete(key);p.delete('visitPage');if(key==='sort'&&p.has('lat')){p.delete('lat');p.delete('lng');}return path+(p.size?'?'+p:'');};
 return <><nav className="rv-explore-links rv-tags" aria-label="빠른 필터">{shortcuts.map(([name,params])=><Link key={name} to={path+(params?'?'+params:'')} aria-current={current===params?'page':undefined}>{name}</Link>)}</nav>
 {active.length>0&&<div className="p2-chips"><span className="p2-chips-label">적용한 필터</span><ul>{active.map(([k,v])=><li key={k}>
   <Link to={without(k)} aria-label={chipText(k,v)+' 필터 지우기'}>{chipText(k,v)}<span aria-hidden="true">×</span></Link></li>)}</ul>
   <Link className="p2-chips-clear" to={path+(query.get('view')?'?view='+query.get('view'):'')}>모두 지우기</Link></div>}
 <form className="form p2-filters" onSubmit={e=>{
   e.preventDefault();const f=new FormData(e.currentTarget);const next=new URLSearchParams();
   for(const [k,v] of f)if(String(v).trim())next.set(k,String(v).trim());
   if(query.get('view')&&!(previewEnabled&&query.get('view')==='map'&&next.has('kind')&&next.get('kind')!=='visit'))next.set('view',query.get('view')!);
   if(previewEnabled&&query.get('reviews')==='5000'&&(!next.get('kind')||next.get('kind')==='visit'))next.set('reviews','5000');
   for(const k of ['lat','lng'])if(query.has(k))next.set(k,query.get(k)!);
   update(next);
 }}>
  <Field label="검색" name="q" value={query.get('q')??''}/>
  <Select label="카테고리" name="category" options={{'':'전체',...(category.includes(',')?{[category]:categoryText(category)}:{}),...categories}} value={category}/>
    <Field label="지역" name="region" value={query.get('region')??''}/>
    <Select label="채널" name="channel" options={{'':'전체',...channels}} value={query.get('channel')??''}/>
  <Select label="체험 방식" name="kind" options={{'':'전체',...kinds}} value={query.get('kind')??''}/>
  <Select label="정렬" name="sort" options={sortNames} value={query.get('sort')??''}/>
  <details className="p2-more" open={openAdvanced}>
   <summary>상세 필터{openAdvanced?' · '+advanced.filter(k=>query.has(k)).length+'개 적용':''}</summary>
   <div className="p2-more-grid">
    <Select label="모집 상태" name="state" options={{'':'전체',...stateNames}} value={query.get('state')??''}/>
    <Select label="기획 필터" name="window" options={{'':'전체',...windowNames}} value={query.get('window')??''}/>
    <Field label="최소 스탬프" name="minStamps" type="number" value={query.get('minStamps')??''}/>
    <Select label="신청 자격" name="eligibility" options={{'':'모두',...eligibilityNames}} value={query.get('eligibility')??''}/>
    <Select label="프리미어 자격" name="premier" options={{'':'일반·프리미어 전체',...premierOptions}} value={query.get('premier')??''}/>
    <Select label="방문 가능 요일" name="day" options={{'':'모두',...Object.fromEntries(Array.from(dayNames,(v,i)=>[i,v]))}} value={query.get('day')??''}/>
    <Select label="획득 스티커" name="sticker" options={{'':'모두',...Object.fromEntries(STICKERS.map(s=>[s.id,s.name+(s.category==='special'?' · 특별':'')]))}} value={query.get('sticker')??''}/>
   </div>
  </details>
  <div className="p2-row p2-filter-actions"><button className="btn btn-primary">필터 적용</button>
   <button type="button" className="btn" onClick={()=>{
    setGeoError('');
    if(!navigator.geolocation){setGeoError('이 기기에서는 위치를 가져올 수 없어요.');return;}
    navigator.geolocation.getCurrentPosition(({coords})=>{
      const p=new URLSearchParams(query);
      p.set('lat',coords.latitude.toFixed(3));p.set('lng',coords.longitude.toFixed(3));p.set('sort','distance');update(p);
    },()=>setGeoError('위치를 사용할 수 없어요. 지역을 직접 입력해 주세요.'),{timeout:8000});
   }}>내 위치 기준</button>
   <Link to="/experiences" className="btn btn-ghost">초기화</Link><span role="status" className="p2-geo">{geoError}</span></div>
 </form></>;
}

export function CampaignResults({rows,map,query,bookmarks,refresh,previews,previewLoading}:{previews?:Visit[];previewLoading?:boolean;rows:Campaign[];map:boolean;query:URLSearchParams;bookmarks?:Set<string>;refresh:()=>void}){
 const [selected,setSelected]=useState<string|null>(null);
 const [useAtlas,setUseAtlas]=useState(false);
 const search=query.toString();
 const onlyPremier=!!query.get('premier')||query.get('view')==='premier';
 const visits=useMemo(()=>onlyPremier?[]:filterVisits(previews??[],new URLSearchParams(search),map),[onlyPremier,previews,search,map]);
 const examples=useMemo(()=>visits.map(pin),[visits]);
 const picked=visits.find(v=>visitId(v)===selected);
 const items=useMemo(()=>rows.flatMap<MapItem>(c=>{
  const v=c.details.visit;
  if(!v||!c.mapEligible)return [];
  const venue:MapItem['venue']={id:c.id,brandId:c.organization_id,name:c.details.venue,category:'other',address:v.address,roadAddress:v.address,
    region:{sido:c.details.region,sigungu:''},latitude:v.latitude,longitude:v.longitude,verificationStatus:__HOSTED__?'verified':'demo',isVerified:__HOSTED__,mapApproved:__HOSTED__,demo:!__HOSTED__};
  return [{venue,campaigns:[],distanceKm:c.distanceKm??undefined}];
 }).concat(examples),[rows,examples]);
 const params=new URLSearchParams(query);
 params.delete('view'); const listUrl='/experiences'+(params.size?'?'+params:'');params.set('view','map');
 const visible=map?rows.filter(c=>c.kind==='visit'&&(!__HOSTED__||c.mapEligible)):rows;
 return <>
  <div className="p2-row p2-results-head"><p role="status" className="p2-count">
    {(!visits.length&&!previewLoading||visible.length>0)&&<>검색 결과 <b className="num">{visible.length}</b>건</>}
    {visits.length>0&&<>{visible.length>0&&' · '}방문형 예시 <b className="num">{visits.length}</b>곳</>}
   </p>
   <nav className="ui-tabs" aria-label="보기 방식"><Link to={listUrl} aria-current={!map?'page':undefined}>목록</Link><Link to={'/experiences?'+params} aria-current={map?'page':undefined}>지도</Link></nav></div>
  {!onlyPremier&&previews&&(visits.length>0||query.has('reviews')||query.has('region'))&&<VisitControls list={previews} query={query}/>}
  {visits.length>0&&<p className="visit-note">개발용 매장 예시예요. 실제 신청이나 보상 지급은 진행하지 않아요.</p>}
  {map&&<section id="visit-map" className="p2-map" aria-label="방문형 체험단 지도">{!__HOSTED__&&<p className="notice">개발 데이터 지도 · 위치는 테스트 예시예요.</p>}
    {useAtlas&&examples.length>0
      ? <VisitAtlas items={examples} selectedId={picked?visitId(picked):null} onSelect={setSelected}/>
      : <NaverExperienceMap items={items} selectedId={selected} onSelect={setSelected} fitKey={search+':'+items.length} label="방문형 체험단 지도" onProblem={previewEnabled?()=>setUseAtlas(true):undefined}/>}
    {picked&&<div className="p2-row visit-pick"><Link className="btn" to={visitLink(query,{visit:picked.name})}>{picked.name} 상세 보기 →</Link><span>{picked.address}</span></div>}
    {selected&&visible.some(c=>c.id===selected)&&<div className="rv-actions"><Link className="btn" to={'/experiences/'+selected}>{rows.find(c=>c.id===selected)?.title} 상세 보기</Link>
      {bookmarks&&<BookmarkButton key={selected} id={selected} saved={bookmarks.has(selected)} reload={refresh}/>}</div>}
  </section>}
  {!visible.length&&!visits.length&&!previewLoading&&<StateView title="조건에 맞는 체험단이 없어요" actions={<><Link className="btn btn-sm" to="/experiences">전체 체험단 보기</Link><Link className="btn btn-sm btn-ghost" to="/experiences?state=scheduled">모집 예정 보기</Link></>}>
   필터를 하나씩 지우거나 모집 예정인 체험단을 확인해 보세요.</StateView>}
  {visible.length>0&&<ul className="xgrid p2-results">{visible.map(c=><li key={c.id} aria-current={map&&selected===c.id?true:undefined}>
   {map&&c.mapEligible&&<button className="btn btn-sm" type="button" onClick={()=>setSelected(c.id)}>지도에서 선택</button>}
   <ServerCampaignCard c={c} headingLevel={2} action={bookmarks&&<BookmarkButton id={c.id} saved={bookmarks.has(c.id)} reload={refresh}/>}/></li>)}</ul>}
  {visits.length>0&&<section aria-label="방문형 예시 목록">
    {visible.length>0&&<h2>오프라인 체험단 예시</h2>}
    <VisitList visits={visits} query={query} selected={selected} onSelect={map?id=>{
      setSelected(id);document.getElementById('visit-map')?.scrollIntoView({block:'start'});
    }:undefined}/>
  </section>}
 </>;
}
