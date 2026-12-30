import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from '../router';
import { Mascot } from '../art/Mascot';
import { mediaNames } from '../data/creator-tiers';
import { normalizeMedia, type MediaType } from '../data/creator-media';
import { balanceOf, membershipOf } from '../api/demo';
import { useDemo } from '../api/hooks';
import type { User } from '../api/types';

const types = Object.keys(mediaNames) as MediaType[];
const editMedia = '/my/profile?section=media#profile-media';
const icon = {
  blog: <path d="M5 5h4.6l4.8 7.2V5H19v14h-4.6l-4.8-7.2V19H5z" />,
  instagram: <><g fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/></g><circle cx="17.6" cy="6.5" r="1.2"/></>,
  youtube: <path fillRule="evenodd" d="M2 8q.4-3 3.5-3h13Q22 5 22 9v6q0 4-3.5 4h-13Q2 19 2 15ZM10 8.5v7l6-3.5z" />,
};

export function MediaSummary({channels,to=editMedia}:{
  channels:Partial<Record<MediaType,string>>; to?:string;
}) {
  const rows = types.map(type => ({type, profile:normalizeMedia(type, channels[type] ?? '')}));
  const total = rows.filter(row => row.profile).length;
  return <Link className="my-media-summary" to={to}>
    <span className="profile-media-heading">
      <strong>미디어 연결 <span>{total} / {rows.length}</span></strong>
      <span>{total ? '관리' : '연결하기'} <span aria-hidden="true">→</span></span>
    </span>
    <span className="profile-media-list">
      {rows.map(({type,profile}) => <span key={type} data-channel={type} data-linked={!!profile}>
        <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true">{icon[type]}</svg>
        <span><span>{mediaNames[type]}</span>
          <b title={profile?.name}>{profile ? <><span className="sr-only">등록됨 </span>{profile.name}</> : channels[type] ? '주소 확인 필요' : '연결 안 됨'}</b>
        </span>
      </span>)}
    </span>
  </Link>;
}

function Face() {
  return <span className="quick-face" aria-hidden="true"><Mascot pose="joy" size={52}/></span>;
}

export function ProfileIdentity({name,subtitle,avatar}:{name:string;subtitle?:string;avatar?:string}) {
  return <Link className="quick-identity" to="/my/profile">
    {avatar ? <img className="quick-face" src={avatar} alt="" referrerPolicy="no-referrer"/> : <Face/>}
    <span><strong>{name}</strong>{subtitle && <span>{subtitle}</span>}</span>
    <span>프로필 수정 <span aria-hidden="true">→</span></span>
  </Link>;
}

export function ProfileTotals({applications,stamps,reviews}:{applications:number;stamps:number;reviews:number}) {
  return <div className="quick-totals">
    <Link to="/my/experiences">나의 체험단<b>{applications}</b></Link>
    <Link to="/my/reviews">작성한 리뷰<b>{reviews}</b></Link>
    <Link to="/my/stamps">보유 스탬프<b>{stamps}</b></Link>
  </div>;
}

function ExplorerCard({user}:{user:User}) {
  const data=useDemo(s=>({
    tier:membershipOf(s,user.id),
    stamps:balanceOf(s,user.id).available,
    applications:s.applications.filter(a=>a.userId===user.id && a.status!=='cancelled').length,
    reviews:s.reviews.filter(r=>r.userId===user.id).length,
  }));
  return <>
    <ProfileIdentity name={user.nickname} subtitle={'멤버십 · '+data.tier}/>
    <MediaSummary channels={user.channels}/>
    <ProfileTotals {...data}/>
  </>;
}

export function ProfileMenu({user,children}:{user?:User;children?:ReactNode}) {
  const id=useId();
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const [open,setOpen]=useState(false);
  const {full}=useLocation();
  useEffect(()=>setOpen(false),[full]);
  useEffect(()=>{
    if(!open)return;
    function outside(e:Event) {
      if(e.target instanceof Node && !root.current?.contains(e.target))setOpen(false);
    }
    function onKey(e:KeyboardEvent) {
      if(e.key!=='Escape')return;
      setOpen(false);
      trigger.current?.focus({preventScroll:true});
    }
    document.addEventListener('pointerdown',outside);
    document.addEventListener('focusin',outside);
    document.addEventListener('keydown',onKey);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('focusin',outside);
      document.removeEventListener('keydown',onKey);
    };
  },[open]);
  return <div ref={root} className="profile-quick">
    <button type="button" className="btn btn-sm profile-toggle" ref={trigger} aria-expanded={open}
      aria-label={user?'내 프로필 · '+user.nickname:'내 프로필'} aria-controls={open?id:undefined}
      onClick={()=>setOpen(value=>!value)}>
      <Face/><span className="quick-name">{user?.nickname??'내 프로필'}</span>
      <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
    </button>
    {open && <section className="profile-popover" id={id} aria-label="내 프로필"
      onClick={e=>{if((e.target as Element).closest('a'))setOpen(false);}}>
      {user ? <ExplorerCard user={user}/> : children}
    </section>}
  </div>;
}

export function ExplorerSummary({user}:{user:User}) {
  const tier=useDemo(s=>membershipOf(s,user.id));
  return <section className="card explorer-summary" aria-label="내 프로필과 미디어">
    <div className="explorer-info">
      <Mascot pose="flag" size={68}/>
      <div>
        <div className="explorer-title"><strong>{user.nickname}</strong>
          <span className="explorer-tier" title="지난달 체험을 마치고 승인받은 리뷰 기준">{user.role==='admin'?'운영자':'멤버십 · '+tier}</span>
        </div>
        <p>{user.intro || '프로필에 한 줄 소개를 적어 보세요.'}</p>
      </div>
      <Link to="/my/profile" className="btn btn-sm">프로필 수정</Link>
    </div>
    <MediaSummary channels={user.channels}/>
  </section>;
}
