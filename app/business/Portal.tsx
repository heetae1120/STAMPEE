import {freeRecruitment} from '../auth/managed';
import { useSectionMenu } from '../components/SectionMenu';
import {Orders,buy} from '../commerce/Orders';
import {Store} from '../commerce/Catalog';
import {Verification} from '../compliance/Verification';
import { Mascot } from '../art/Mascot';

import { AuthNav } from '../auth/navigation';
import { useContext, useState } from 'react';
import { Link, navigate, useLocation } from '../router';
import { ActionForm, Field, Select } from '../phase02/forms';
import { api, channels, displayTime, label, LocalError, type Actor, type Meta, type Notice } from '../phase02/model';
import { auditLabels, DataState, inquiryKinds, inquiryStates, money, percent, Section, useBusinessData, type BusinessCampaign, type Dashboard, type DirectoryRecord, type Inquiry } from './model';
import Wizard from './Wizard';
import { Stat, Stats, StateView, Status } from '../components/system';
import Services, { InquiryFields } from './Services';
import { Directory } from './Directory';
import { CampaignWork } from './Work';
import { BusinessAnalytics } from './Analytics';

const menus={business:'개요',campaigns:'캠페인',applicants:'신청자',reviews:'리뷰 콘텐츠',reports:'결과 보고서',analytics:'성과 분석',brands:'브랜드',venues:'매장',
 notifications:'알림',services:'상품·비용',inquiries:'문의',settings:'설정',...(__HOSTED__?{verification:'사업자 인증',shop:'모집 상품 구매',orders:'주문·결제'}:{})};
const statuses=['draft','pending','changes','approved','scheduled','open','closed','selecting','experiencing','reviewing','completed','cancelled','archived'];
const detailPath=(c:BusinessCampaign)=>'/business/campaigns/'+c.id;
const progress:Record<string,number>={draft:0,changes:0,pending:1,approved:2,scheduled:2,open:3,closed:4,selecting:4,experiencing:5,reviewing:6,completed:7};
function CampaignRows({rows,tab='overview'}:{rows:BusinessCampaign[];tab?:string}){
 if(!rows.length)return <p className="biz-empty">조건에 맞는 캠페인이 없어요.</p>;
 return <ul className="biz-campaigns">{rows.map(c=><li key={c.id}>
   {c.details.image&&<img src={c.details.image} alt="" referrerPolicy="no-referrer" loading="lazy"/>}
   <div><strong><Link to={detailPath(c)+'?tab='+tab}>{c.title}</Link></strong><p>{c.details.brand} {c.details.venue&&'· '+c.details.venue}</p>
    <small>정원 {c.quota} · 신청 {c.applicants} · 선정 {c.selected} · 리뷰 제출 {c.submitted} · 승인 {c.approved}</small></div>
   <div><span className="biz-badge">{label(c.state)}</span>
    {c.state in progress&&<progress aria-label="운영 단계 진행률" max={7} value={progress[c.state]}/>}
   </div>
   <Link to={detailPath(c)+'?tab=clone'}>복제·재진행</Link>
 </li>)}</ul>;
}
function DashboardView({data}:{data:Dashboard}){
 const {campaigns:rows,now}=data;
 const count=(key:'applicants'|'selected'|'experienced'|'submitted'|'approved')=>rows.reduce((sum,c)=>sum+c[key],0);
 const completed=rows.filter(c=>c.state==='completed').length;
 const next=rows.flatMap(c=>['open','scheduled','closed','selecting','experiencing','reviewing'].includes(c.state)?[
   {c,label:'모집 시작',at:c.recruit_start},{c,label:'모집 마감',at:c.recruit_end},{c,label:'선정 발표',at:c.announce_at},
   {c,label:'체험 종료',at:c.experience_end},{c,label:'리뷰 마감',at:c.review_due},
   ...(c.details.delivery?[{c,label:'배송 예정',at:c.details.delivery.expectedAt}]:[]),
 ].filter(d=>Date.parse(d.at)>=Date.parse(now)):[]).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(0,6);
 const todo=rows.flatMap(c=>[
   c.unreviewed>0&&['신규 신청 확인','applicants'], c.state==='selecting'&&['선정 후보 검토','applicants'],
   c.visits>0&&['방문 일정 확인','progress'],c.deliveries>0&&['배송 상태 확인','progress'],
   ['experiencing','reviewing'].includes(c.state)&&Date.parse(c.review_due)>=Date.parse(now)&&Date.parse(c.review_due)-Date.parse(now)<172800000&&['리뷰 마감 임박','reviews'],
   c.state==='changes'&&['운영자 보완 요청','overview'],c.state==='approved'&&['견적과 주문 확인','overview'],c.pending_reviews>0&&['신규 리뷰 확인','reviews'],
 ].filter((item):item is string[]=>Array.isArray(item)).map(([name,tab])=>({c,name,tab})));
 return <>
   {!rows.length?<StateView title="선택한 범위에 등록된 캠페인이 없어요" actions={<><Link className="btn btn-sm" to="/business/brands">브랜드 등록</Link><Link className="btn btn-sm" to="/business/campaigns/new">첫 캠페인 만들기</Link></>}>
      조직 정보와 별도로 모집에 사용할 브랜드를 등록하세요. 방문형은 매장 등록과 검증도 필요해요.</StateView>:<>
     <Stats label="캠페인 현황">
      <Stat label="전체 캠페인" value={rows.length} to="/business/campaigns"/>
      <Stat label="모집 중" value={rows.filter(c=>c.state==='open').length} to="/business/campaigns?state=open"/>
      <Stat label="진행 중" value={rows.filter(c=>['selecting','experiencing','reviewing'].includes(c.state)).length} note="선정·체험·리뷰"/>
      <Stat label="캠페인 완료율" value={percent(completed/rows.length)} note={'완료 '+completed+'건'}/>
     </Stats>
     <section className="biz-panel biz-flow" aria-labelledby="biz-flow-title"><h2 id="biz-flow-title">리뷰어 진행 흐름</h2>
      <ol className="biz-funnel">{([['유효 신청자','applicants'],['선정 리뷰어','selected'],['체험 완료','experienced'],['리뷰 제출','submitted'],['승인 리뷰','approved']] as const).map(([name,key])=>
        <li key={key}><span>{name}</span><b className="num">{count(key)}</b></li>)}</ol>
      <p className="biz-note">선택한 브랜드·매장 범위의 전체 캠페인 합계예요. 자세한 비율은 <Link to="/business/analytics">성과 분석</Link>에서 확인해요.</p>
     </section></>}
   <div className="biz-two">
     <Section title="처리할 업무">{todo.length?<ul className="ui-rows">{todo.slice(0,10).map(x=><li key={x.c.id+x.name}>
       <span className="ui-row-main"><Link to={detailPath(x.c)+'?tab='+x.tab}>{x.c.title}</Link><span className="ui-row-meta">{label(x.c.state)}</span></span>
       <Status tone={x.name.includes('보완')||x.name.includes('임박')?'warn':'info'}>{x.name}</Status></li>)}</ul>
       :<p className="biz-empty-line">대기 중인 업무가 없어요.</p>}</Section>
     <Section title="다음 일정">{next.length?<ul className="ui-rows">{next.map(x=><li key={x.c.id+x.label}>
       <span className="ui-row-main"><Link to={detailPath(x.c)}>{x.c.title}</Link><span className="ui-row-meta">{x.label}</span></span>
       <time dateTime={x.at} className="biz-when">{displayTime(x.at)}</time></li>)}</ul>:<p className="biz-empty-line">다가오는 일정이 없어요.</p>}</Section>
   </div>
   <Section title="캠페인 현황"><CampaignRows rows={rows.slice(0,6)}/></Section>
   <div className="biz-two"><Section title="최근 활동">{data.recent.length?<ul>{data.recent.map(x=><li key={x.id}>
     <Link to={'/business/campaigns/'+x.campaign_id}>{x.title}</Link> · {auditLabels[x.action]??'운영 기록'} · {displayTime(x.created_at)}</li>)}</ul>:<p>등록된 활동이 없어요.</p>}</Section>
     <Section title="최근 승인 콘텐츠">{data.content.length?<ul>{data.content.map((x,i)=><li key={i}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title} · {channels[x.channel]}</a></li>)}</ul>:<p>승인된 콘텐츠가 없어요.</p>}</Section></div>
 </>;
}
function Inquiries({query,rev,refresh}:{query:URLSearchParams;rev:number;refresh:()=>void}){
 const state=useBusinessData<Inquiry[]>('/business/inquiries',rev);
 const kind=query.get('kind')??'new_campaign', campaign=query.get('campaign'), application=query.get('application');
 return <><h1>운영자 문의</h1><Section title="새 문의 접수">
   <ActionForm key={query.toString()} button="문의 접수" onDone={refresh} run={f=>api('/business/inquiries',{
     ...Object.fromEntries(f),campaign_id:campaign,application_id:application,
   })}>
     {campaign&&<p><Link to={'/business/campaigns/'+campaign}>이 캠페인과 연결된 문의</Link></p>}
     <Select label="문의 유형" name="kind" options={inquiryKinds} value={kind}/><InquiryFields/>
   </ActionForm>
 </Section><DataState state={state} retry={refresh}>{rows=><Section title="문의 내역">
   {!rows.length&&<p>접수된 문의가 없어요.</p>}
   {rows.map(i=><details id={i.id} className="biz-item" key={i.id} open={query.get('inquiry')===i.id||undefined}>
     <summary>{i.subject} · {inquiryStates[i.state as keyof typeof inquiryStates]}</summary>
     <p>{i.message}</p>{i.estimate&&<p>{i.estimate.productName} · {money(i.estimate.total)} · 참고용</p>}
     {i.replies.map((r,index)=><blockquote key={index}>{r.message}<br/><small>{displayTime(r.created_at)}</small></blockquote>)}
   </details>)}
 </Section>}</DataState></>;
}
function Notifications({rev,refresh}:{rev:number;refresh:()=>void}){
 const state=useBusinessData<Notice[]>('/business/notifications',rev);
 return <><h1>알림</h1><DataState state={state} retry={refresh}>{rows=>rows.length?<ul className="biz-campaigns">{rows.map(n=><li key={n.id}>
   <div><Link to={n.kind==='payment'?'/business/orders?id='+n.subject:n.kind==='inquiry'?'/business/inquiries?inquiry='+n.subject:n.kind==='venue'?'/business/venues':'/business/campaigns/'+n.subject}>{n.message}</Link>
     <p>{displayTime(n.created_at)}</p></div>
   {n.read_at?<span className="biz-badge">읽음</span>:<ActionForm button="읽음 처리" run={()=>api('/me/notifications/'+n.id+'/read',{})} onDone={refresh}>{null}</ActionForm>}
 </li>)}</ul>:<p className="biz-empty">아직 알림이 없어요.</p>}</DataState></>;
}
function Settings({rev,refresh}:{rev:number;refresh:()=>void}){
 const state=useBusinessData<{name:string;contact_email:string}>('/business/settings',rev);
 return <><h1>사업자 설정</h1><DataState state={state} retry={refresh}>{settings=><Section title={settings.name}>
   <ActionForm button="연락처 저장" run={f=>api('/business/settings',{contact_email:f.get('contact_email')},'PATCH')} onDone={refresh}>
     <Field label="업무용 이메일" type="email" name="contact_email" value={settings.contact_email} required/>
   </ActionForm>
 </Section>}</DataState></>;
}
function Workspace({actor,path,query,revision,refresh}:{actor:Actor;path:string;query:URLSearchParams;revision:number;refresh:()=>void}){
 const session=useContext(AuthNav);
 const trial=session?.trialCampaigns;
 const menu=useSectionMenu();
 const group=path.split('/')[2]??'business', id=group==='campaigns'?path.split('/')[3]:undefined;
 const listPage=['business','campaigns','applicants','reviews','reports'].includes(group)&&!id;
 const brands=useBusinessData<DirectoryRecord[]>('/business/directory/brands',revision),venues=useBusinessData<DirectoryRecord[]>('/business/directory/venues',revision);
 const data=useBusinessData<Dashboard>(listPage?'/business/campaigns?'+query:'',revision);
 const meta=useBusinessData<Meta>(id?'/meta':'',revision);
 const notices=useBusinessData<Notice[]>(group==='notifications'?'':'/business/notifications',revision);
 function scope(key:string,value:string){
   const clone=new URLSearchParams(listPage?query:undefined);
   if(value)clone.set(key,value);else clone.delete(key);
   if(key==='brand_id')clone.delete('venue_id');
   navigate((listPage?path:'/business')+(clone.size?'?'+clone:''));
 }
 const mode=group==='brands'||group==='venues'?group:null;
 return <div className="biz-shell">
   <a className="biz-skip" href="#main">본문으로 건너뛰기</a>
   <aside className="biz-sidebar" onKeyDown={menu.onKeyDown} onClick={menu.onClick}>
     <Link className="biz-brand" to="/business"><Mascot pose="idle" size={34}/><b>STAMPEE <span>사업자 센터</span></b></Link>
     <button type="button" className="biz-menu-toggle" aria-controls="biz-menu" {...menu.toggle}>{menu.open?'메뉴 닫기':'업무 메뉴'}</button>
     <nav id="biz-menu" data-open={menu.open} aria-label="사업자 업무">{Object.entries(menus).filter(([key])=>!freeRecruitment||!['shop','services','orders'].includes(key)).map(([key,name])=>
       <Link key={key} to={key==='business'?'/business':'/business/'+key} aria-current={group===key?'page':undefined}>{name}</Link>)}
       <Link to="/brands">서비스 소개</Link>
     </nav>
   </aside>
   <div className="biz-body">
    <header className="biz-top">
     <div className="biz-scope"><label>브랜드<select value={query.get('brand_id')??''} onChange={e=>scope('brand_id',e.target.value)}>
       <option value="">전체 브랜드</option>{brands.data?.map(b=><option key={b.id} value={b.id}>{b.profile.name}</option>)}
     </select></label>
     <label>매장<select value={query.get('venue_id')??''} onChange={e=>scope('venue_id',e.target.value)}>
       <option value="">전체 매장</option>{venues.data?.filter(v=>!query.get('brand_id')||v.brand_id===query.get('brand_id')).map(v=><option key={v.id} value={v.id}>{v.profile.name}</option>)}
     </select></label></div>
     <Link to="/business/notifications">알림 {notices.data?.filter(n=>!n.read_at).length||''}</Link>
     {__HOSTED__?<Link to="/account">계정 설정</Link>:<Link to="/campaign-ops" title="개발 계정 변경">{actor.nickname}</Link>}
    </header>
    <main id="main" tabIndex={-1} className="biz-main">
     {trial&&<aside className="trial-entryway">
       <div><strong>비공개 모집 테스트</strong><p>내 카카오 체험단 계정으로 신청하고 여기서 신청자를 확인해 보세요. 결제는 없어요.</p></div>
       <Link className="btn btn-primary" to="/business/trial">테스트 모집 등록 · 신청자 확인</Link>
     </aside>}
     <p className="biz-environment">{__HOSTED__?(actor.verification==='verified'?(freeRecruitment?'사업자 인증 완료 · 무료 모집':session?.privateBeta?'수동 인증 승인 · 베타 무료 모집 전용':document.querySelector('meta[name="stampy-journey"]')?'수동 인증 승인 · 검토를 통과한 모집에 시험 쿠폰을 적용하세요.':'수동 인증 승인 · 결제 준비 중'):'사업자 인증 대기 · 브랜드와 캠페인 초안을 준비할 수 있습니다. 모집 공개와 구매는 제한됩니다.'):'개발 환경 · 테스트 데이터만 사용'} {__HOSTED__&&<Link to="/business/verification">인증 상태 확인</Link>}</p>
     {__HOSTED__&&group==='verification'&&<Verification owner={actor.owner} betaEvidence={session?.privateBeta&&session.betaEvidence}/>}
     {listPage&&<>
       <div className="biz-page-heading"><div><h1>{group==='business'?'사업자 대시보드':menus[group as keyof typeof menus]}</h1>
         <p>캠페인의 모집, 체험 및 콘텐츠 현황을 확인하세요.</p></div>{brands.data?.length===0?<Link className="biz-primary" to="/business/brands">첫 브랜드 등록</Link>:<Link className="biz-primary" to="/business/campaigns/new">{trial?'일반 캠페인 초안 작성':'새 캠페인 등록'}</Link>}</div>
       {group==='business'&&<nav className="biz-route" aria-label="첫 모집 준비">
          <Link to="/business/brands">01 브랜드 {brands.data?.length?'관리':'등록'}</Link>
          {__HOSTED__&&<Link to="/business/verification">02 사업자 {actor.verification==='verified'?'승인 완료':'인증'}</Link>}
          <Link to="/business/campaigns?state=draft">{__HOSTED__?'03':'02'} 임시저장한 모집 이어쓰기</Link>
          {freeRecruitment?<p>모집 비용은 없어요. 운영자 승인 후 캠페인 현황에서 직접 공개하거나 예약하세요.</p>:session?.privateBeta&&<p>초대 베타는 검수 승인 후 전액 할인 쿠폰으로 0원 주문을 완료해야 공개할 수 있어요. 유료 모집은 중지 상태예요.</p>}
       </nav>}
       {group!=='business'&&<form className="biz-filters" key={query.toString()} onSubmit={e=>{
         e.preventDefault();const next=new URLSearchParams(query);for(const [key,value] of new FormData(e.currentTarget)){if(value)next.set(key,String(value));else next.delete(key);}
         navigate(path+'?'+next);
       }}>
        <Field label="캠페인 검색" name="q" value={query.get('q')??''}/>
        <Select label="진행 상태" name="state" value={query.get('state')??''} options={{'':'전체',...Object.fromEntries(statuses.map(s=>[s,label(s)]))}}/>
        <button type="submit">검색</button>
       </form>}
       <DataState state={data} retry={refresh}>{result=>group==='business'?<DashboardView data={result}/>:
         <CampaignRows rows={result.campaigns} tab={group==='reports'?'report':['applicants','reviews'].includes(group)?group:'overview'}/>}</DataState>
     </>}
     {(mode||id)&&<DataState state={brands} retry={refresh}>{brandList=><DataState state={venues} retry={refresh}>{venueList=>
       mode?<Directory mode={mode} records={mode==='brands'?brandList:venueList} brands={brandList} refresh={refresh}/>:
       <DataState state={meta} retry={refresh}>{data=>id==='new'?<><h1>새 캠페인 등록</h1><Wizard verified={actor.verification==='verified'} brands={brandList} venues={venueList} meta={data}/></>:
         <CampaignWork owner={actor.owner} verified={actor.verification==='verified'} key={id} id={id!} query={query} refresh={refresh} revision={revision} brands={brandList} venues={venueList} meta={data}/>}</DataState>
     }</DataState>}</DataState>}
     {group==='analytics'&&<BusinessAnalytics query={query}/>}
     {freeRecruitment&&['shop','services','orders'].includes(group)&&<p>무료 모집은 주문 없이 진행해요. <Link to="/business/campaigns">내 캠페인 보기</Link></p>}
     {__HOSTED__&&!freeRecruitment&&group==='shop'&&<Store buy={buy}/>}
     {__HOSTED__&&!freeRecruitment&&group==='orders'&&<Orders/>}
     {__HOSTED__&&!freeRecruitment&&group==='services'&&<Link className="btn" to="/business/shop">판매 상품과 확정 견적</Link>}
     {!freeRecruitment&&group==='services'&&<><h1>서비스 상품과 예상 비용</h1><Services/></>}
     {group==='notifications'&&<Notifications rev={revision} refresh={refresh}/>}
     {group==='inquiries'&&<Inquiries query={query} rev={revision} refresh={refresh}/>}
     {group==='settings'&&<Settings rev={revision} refresh={refresh}/>}
     {!listPage&&!id&&!Object.prototype.hasOwnProperty.call(menus,group)&&<p>업무 페이지를 찾을 수 없어요. <Link to="/business">개요로 돌아가기</Link></p>}
    </main>
   </div>
 </div>;
}
export default function Portal(){
 const {path,query}=useLocation();
 const [revision,setRevision]=useState(0), refresh=()=>setRevision(v=>v+1);
 const auth=useBusinessData<Actor>('/me',revision);
 if(auth.error instanceof LocalError&&auth.error.status===401||auth.data&&auth.data.role!=='business')
   return <main id="main" className="biz-signin"><h1>STAMPEE 사업자 센터</h1>{__HOSTED__?<p>로그인 서비스 준비 중이에요.</p>:<><p>사업자 개발 계정으로 이용할 수 있어요.</p>
     <Link className="biz-primary" to="/campaign-ops">개발 계정 선택</Link></>} <Link to="/brands">서비스 소개</Link></main>;
 return <DataState state={auth} retry={refresh}>{actor=><Workspace actor={actor} path={path} query={query} revision={revision} refresh={refresh}/>}</DataState>;
}
