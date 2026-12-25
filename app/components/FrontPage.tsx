import { useRef, useState } from 'react';
import type { Campaign } from '../api/types';
import { Masthead, StampTag, TrailPrint } from '../art/FrontPage';
import { KIND_LABEL } from '../data/catalog';
import { examples, visitUrl } from '../data/seoul-map';
import { Link, navigate, useLocation } from '../router';
import { VisitMark } from './map/VisitMark';
import { ProductPhoto } from './ui';

export function FrontHeader({ account }: { account: string }) {
  const [search, setSearch] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return <header className="front-header">
    <Link to="/" className="front-logo" aria-label="STAMPEE 스탬피 홈"><Masthead /></Link>
    <div className="front-bar">
      <nav aria-label="주 메뉴">
        <Link to="/experiences">체험단 찾기</Link>
        <Link to="/explore">탐험지도</Link>
        <Link to="/rewards">리워드샵</Link>
        <Link to="/brands">브랜드 센터</Link>
      </nav>
      <button ref={opener} type="button" aria-label="체험단 검색" aria-expanded={search} onClick={() => setSearch(!search)}>
        <svg viewBox="0 0 28 28" stroke="currentColor" fill="none" strokeWidth="2.2" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><path d="M19 19L26 26"/>
        </svg>
      </button>
      <Link to={account}>{account === '/login' ? '로그인' : account === '/admin' ? '운영' : '마이'}</Link>
    </div>
    {search && <form className="front-search" role="search" onKeyDown={e => {
      if (e.key === 'Escape') { setSearch(false); opener.current?.focus(); }
    }} onSubmit={e => {
      e.preventDefault();
      const term = String(new FormData(e.currentTarget).get('q')).trim();
      navigate('/experiences' + (term ? '?q=' + encodeURIComponent(term) : ''));
    }}>
      <input type="search" autoFocus name="q" aria-label="체험단 검색어" placeholder="상품명이나 매장명으로 검색" maxLength={100}/>
      <button type="submit" className="btn btn-sm">검색</button>
    </form>}
  </header>;
}

const filters = [['all','전체'], ['visit','방문형'], ['delivery','배송형']] as const;
// Use the original lifestyle photos across the first row. Packshots stay uncropped.
const covers = ['polo-socks', 'reqm-acone', 'granhand-sachet'];
const captions: Record<string,string> = {
  'polo-socks': '폴로 랄프 로렌 양말 기프트 세트', 'reqm-acone': '리큐엠 무선충전 오브제',
  'granhand-sachet': '그랑핸드 사쉐 세트', 'might-pizza': '은평 마이트피자',
  'reqm-qp1000c': '리큐엠 미니 보조배터리', 'reqm-qp2000c': '리큐엠 대용량 보조배터리',
  'reqm-qpd330': '리큐엠 30W 고속 충전기', 'pulio-minimax': '풀리오 미니맥스 마사지건',
};

export function FrontPage({ campaigns }: { campaigns: Campaign[] }) {
  const { query } = useLocation();
  const kind = filters.find(([key]) => key === query.get('kind'))?.[0] ?? 'all';
  const selected = campaigns.filter(c => kind === 'all' || c.kind === kind);
  const ordered = [...covers.flatMap(slug => selected.filter(c => c.slug === slug)), ...selected.filter(c => !covers.includes(c.slug))];
  // The visit tab includes the same clearly labelled preview stores as the map.
  const previews = kind === 'visit' ? examples.slice(0, Math.max(0, 9 - ordered.length)) : [];
  return <section className="front" aria-labelledby="front-title">
    <div className="front-banner">
      <h1 id="front-title">오늘의 체험단</h1>
      <Link to="/explore">탐험지도 보기 <span aria-hidden="true">↗</span></Link>
      <TrailPrint />
    </div>
    <div className="front-tabs" role="group" aria-label="체험 방식">
      {filters.map(([key,label]) => <button key={key} type="button" aria-pressed={key === kind}
        onClick={() => navigate(key === 'all' ? '/' : '/?kind=' + key, {keepScroll:true, replace:true})}>{label}</button>)}
    </div>
    <ul className="front-grid">
      {ordered.map((c,i) => <li className="front-item" key={c.id}>
        <Link className="front-card" to={'/experiences/' + c.slug} aria-label={c.title + ' · ' + KIND_LABEL[c.kind]}>
          <div className={'front-photo' + (covers.includes(c.slug) ? ' front-crop' : '')}><ProductPhoto campaign={c} /></div>
          <div className="front-caption"><strong>{captions[c.slug] ?? c.title}</strong><span>{KIND_LABEL[c.kind]} ↗</span></div>
        </Link>
        {i === 0 && <StampTag/>}
      </li>)}
      {previews.map(({venue},i) => <li className="front-item" key={venue.id}>
        <Link className="front-card" to={visitUrl(new URLSearchParams('kind=visit'), venue.name, 'list')}>
          <div className="front-photo"><VisitMark venue={venue}/></div>
          <div className="front-caption"><strong>{venue.name}</strong><span>방문형 예시 ↗</span></div>
        </Link>
        {!ordered.length && i === 0 && <StampTag/>}
      </li>)}
    </ul>
    <div className="front-end">
      <p role="note">데모 버전 · 체험단과 상품은 예시입니다. 신청·적립·교환은 이 브라우저에만 저장되며 실제 제공되지 않습니다. <Link to="/faq">자세히</Link></p>
      <Link to={kind === 'all' ? '/experiences' : '/experiences?kind=' + kind}>{kind === 'all' ? '전체' : KIND_LABEL[kind]} 체험단 더 보기 ↗</Link>
    </div>
  </section>;
}
