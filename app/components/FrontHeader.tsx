import { useRef, useState, type ReactNode } from 'react';
import { Masthead, TrailPrint } from '../art/FrontPage';
import { Link, navigate, useLocation } from '../router';

export function FrontHeader({ account, staff, business }: { account: ReactNode; staff?: boolean; business?: boolean }) {
  const [search, setSearch] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return <header className="front-header">
    <div className="front-bar">
      <Link to="/" className="front-logo" aria-label="STAMPEE 스탬피 홈"><Masthead /></Link>
      <nav aria-label="주 메뉴">
        <Link to="/experiences">체험단 찾기</Link>
        <Link to="/explore">탐험지도</Link>
        {!staff && <Link to="/rewards">리워드샵</Link>}
        <Link to={business ? '/business' : '/brands'}>브랜드 센터</Link>
      </nav>
      <button ref={opener} type="button" aria-label="체험단 검색" aria-expanded={search} onClick={() => setSearch(!search)}>
        <svg viewBox="0 0 28 28" stroke="currentColor" fill="none" strokeWidth="2.2" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><path d="M19 19L26 26"/>
        </svg>
      </button>
      {account}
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

export function useFrontKind() {
  const { query } = useLocation();
  return filters.find(([key]) => key === query.get('kind'))?.[0] ?? 'all';
}

export function FrontBanner() {
  const kind = useFrontKind();
  return <>
    <div className="front-banner">
      <h1 id="front-title">오늘의 체험단</h1>
      <Link to="/explore">탐험지도 보기 <span aria-hidden="true">↗</span></Link>
      <TrailPrint />
    </div>
    <div className="front-tabs" role="group" aria-label="체험 방식">
      {filters.map(([key,label]) => <button key={key} type="button" aria-pressed={key === kind}
        onClick={() => navigate(key === 'all' ? '/' : '/?kind=' + key, {keepScroll:true, replace:true})}>{label}</button>)}
    </div>
  </>;
}
