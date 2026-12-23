import {loadView} from '../components/loadView';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, campaignStatus, venueCategoryLabel } from '../data/catalog';
import { campaignsOf, listCampaigns, type MapItem } from '../api/demo';
import { catalogEntries, districts, examples, visitUrl } from '../data/seoul-map';
import { VisitMark } from '../components/map/VisitMark';
import { useAsync, useDemo } from '../api/hooks';
import { Link, navigate, useLocation } from '../router';
import { CategoryTag, ExperienceCard } from '../components/Cards';
import { DemoBadge, Empty, ErrorBox, useTitle } from '../components/ui';
import { Mascot } from '../art/Mascot';
import { Sticker } from '../art/Sticker';

const pages = typeof __STAMPY_PAGES__ !== 'undefined' && __STAMPY_PAGES__;
const KINDS = [['all', '전체'], ['delivery', '배송형'], ['visit', '방문형']] as const;
const PER_PAGE = 12;
const VisitPreview = pages
  ? loadView(() => import('./VisitPreview')) : null;
const ExperienceMap = loadView(() => import('./ExperienceMap'));

function ViewToggle({ view, onChange }: { view: 'list' | 'map'; onChange: (v: 'list' | 'map') => void }) {
  return (
    <div className="seg view-toggle" role="group" aria-label="보기 방식">
      <button aria-pressed={view === 'list'} onClick={() => onChange('list')}>목록 보기</button>
      <button aria-pressed={view === 'map'} onClick={() => onChange('map')}>지도 보기 · 방문형</button>
    </div>
  );
}

const STATUS = [['all', '전체'], ['open', '모집 중'], ['upcoming', '모집 예정'], ['closed', '모집 마감']] as const;
const SORT = [['latest', '최신순'], ['deadline', '마감 임박순'], ['stamps', '스탬프 많은 순']] as const;
const CAT_ART: Record<string, string> = { beauty: 'lipstick', food: 'cake', living: 'candle', home: 'vase', fashion: 'ribbon', tech: 'camera', etc: 'letter' };

export default function Experiences() {
  const { query, path } = useLocation();
  const view = query.get('view') === 'map' ? 'map' : 'list';
  const preview = VisitPreview && query.has('visit');
  useTitle(preview ? '방문 체험단 상세 · 테스트' : view === 'map' ? '내 주변 체험단 지도' : '체험단 모집');
  if (VisitPreview && preview) return <VisitPreview />;
  const switchView = (v: 'list' | 'map') => {
    if (view === v) return;
    const next = new URLSearchParams();
    const district = query.get('district');
    if (pages && district) {
      next.set('district', district);
      if (v === 'list') next.set('kind', 'visit');
    }
    const keep = query.get('q');
    if (keep) next.set('q', keep);
    if (v === 'map') next.set('view', 'map');
    navigate(path + (next.toString() ? '?' + next.toString() : ''), { replace: false, keepScroll: true });
  };
  if (view === 'map') {
    return (
      <>
        <header className="page-head list-head xmap-head">
          <div className="wrap">
            <div>
              <h1 className="h1">내 주변 체험단 지도</h1>
              <p className="lead">{typeof __STAMPY_PAGES__ !== 'undefined' && __STAMPY_PAGES__
                ? '핀을 눌러 방문 체험단 상세를 확인하세요. 매장 로고 일부와 모집 인원은 테스트용이며 실제 제휴·신청은 진행하지 않아요.'
                : '카페, 식당, 미용실, 공방처럼 직접 방문하는 체험단을 실제 지도에서 찾아보세요. 일러스트로 둘러보는 보물지도와는 다른 화면이에요.'}</p>
            </div>
            <ViewToggle view="map" onChange={switchView} />
          </div>
        </header>
        <Suspense fallback={<div className="wrap"><p className="muted">지도를 준비하는 중…</p></div>}>
          <ExperienceMap />
        </Suspense>
      </>
    );
  }
  return <ExperienceList onView={switchView} />;
}

function VisitCard({ item, query }: { item: MapItem; query: URLSearchParams }) {
  const { venue, example } = item;
  const cafe = venue.category === 'cafe';
  return <article className="xcard visit-list-card">
    <div className="xcard-photo">
      <VisitMark venue={venue} />
      <CategoryTag category="food" stickerArt={cafe ? 'cup' : 'cake'} />
    </div>
    <div className="xcard-body">
      <div className="xcard-meta"><span className="badge">방문형</span><DemoBadge text="테스트용" /></div>
      <p className="xcard-brand">서울 {venue.region.sigungu} · {venueCategoryLabel(venue.category)}</p>
      <h3 className="xcard-title"><Link className="stretched" to={visitUrl(query, venue.name, 'list')}>{venue.name} 방문 체험단</Link></h3>
      <p className="xcard-benefit"><b>체험 예시</b> {cafe ? '음료·디저트' : '식사 메뉴'} 방문 후기</p>
      <dl className="xcard-facts">
        <div><dt>주소</dt><dd>{venue.address}</dd></div>
        <div><dt>채널</dt><dd>블로그 · 인스타그램</dd></div>
        <div><dt>인원</dt><dd>{example?.quota}명 (예시)</dd></div>
      </dl>
      <div className="xcard-foot"><span className="small muted">실제 신청 불가</span><span className="xcard-more" aria-hidden="true">상세 보기 →</span></div>
    </div>
  </article>;
}

function ExperienceList({ onView }: { onView: (v: 'list' | 'map') => void }) {
  useTitle('체험단 모집');
  const { query, path } = useLocation();
  const kind = pages ? KINDS.find(([id]) => query.get('kind') === id)?.[0] ?? 'all' : 'all';
  const district = kind === 'visit' ? query.get('district') ?? '' : '';
  const results = useRef<HTMLDivElement>(null);
  const category = query.get('category') ?? 'all';
  const status = query.get('status') ?? 'all';
  const sort = query.get('sort') ?? 'deadline';
  const q = query.get('q') ?? '';
  const fail = query.get('demoError') === '1';
  const [text, setText] = useState(q);
  const headlineCount = useDemo(s => pages ? campaignsOf(s).length + examples.length : campaignsOf(s).filter(c => campaignStatus(c) === 'open').length);
  const applied = useDemo(s => {
    const m: Record<string, number> = {};
    for (const a of s.applications) if (a.status !== 'cancelled') m[a.campaignId] = (m[a.campaignId] ?? 0) + 1;
    return m;
  });

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(query);
    next.delete('page');
    if (patch.kind) next.delete('district');
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === 'all' || (k === 'sort' && v === 'deadline')) next.delete(k); else next.set(k, v);
    }
    const s = next.toString();
    navigate(path + (s ? '?' + s : ''), { replace: true, keepScroll: true });
  };

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => set({ q: text.trim() }), 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const params = useMemo(() => ({ category, status, sort, q }), [category, status, sort, q]);
  const res = useAsync(() => listCampaigns(params, { fail }), [params, fail]);
  const list = pages ? catalogEntries(res.data ?? [], { ...params, kind, district }) : res.data ?? [];
  const filtered = kind !== 'all' || category !== 'all' || status !== 'all' || q;
  const pageCount = pages ? Math.ceil(list.length / PER_PAGE) : 1;
  const page = Math.max(1, Math.min(pageCount, Math.floor(Number(query.get('page'))) || 1));
  const visible = pages ? list.slice((page - 1) * PER_PAGE, page * PER_PAGE) : list;
  const changePage = (n: number) => {
    set({ page: n === 1 ? '' : String(n) });
    results.current?.focus({ preventScroll: true });
    results.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <>
      <header className="page-head list-head">
        <div className="wrap">
          <div>
            <h1 className="h1">체험단 모집</h1>
            <p className="lead">{pages ? '집에서 받아보는 배송형과 매장에 찾아가는 방문형을 둘러보세요. 테스트용 공고는 실제 신청을 받지 않아요.' : '마음에 드는 브랜드를 골라 직접 경험해 보세요. 리뷰 미션이 승인되면 스탬프와 스티커를 받아요.'}</p>
          </div>
          <ViewToggle view="list" onChange={onView} />
          <div className="list-head-art" aria-hidden="true">
            <Mascot pose="discover" size={96} />
            <span className="speech">{pages ? '전체 ' : '지금 '}<b className="num">{headlineCount}</b>{pages ? '개 둘러보기' : '개 모집 중!'}</span>
          </div>
        </div>
      </header>

      <div className="wrap">
        <div className="filters card" role="search" aria-label="체험단 찾기">
          {pages && <div className="kind-row">
            <div className="seg kind-filter" role="group" aria-label="체험 방식">
              {KINDS.map(([id, label]) => <button key={id} data-kind={id} aria-pressed={kind === id}
                onClick={() => { if (kind !== id) set({ kind: id }); }}>{label}</button>)}
            </div>
            {kind === 'visit' && <select aria-label="방문 지역" className="select select-sm" value={district} onChange={e => set({ district: e.target.value })}>
              <option value="">서울 전체 자치구</option>
              {districts.map(d => <option key={d}>{d}</option>)}
            </select>}
          </div>}
          <div className="search-row">
            <label className="search">
              <span className="sr-only">체험단 검색</span>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" /><path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
              <input className="input" type="search" value={text} onChange={e => setText(e.target.value)} placeholder={pages ? '브랜드, 제품, 매장, 지역 검색' : '브랜드, 제품, 혜택으로 찾기'} />
            </label>
            <label className="sort">
              <span className="sr-only">정렬</span>
              <select className="select" value={sort} onChange={e => set({ sort: e.target.value })}>
                {SORT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
          <div className="chip-row" role="group" aria-label="카테고리">
            <button className="chip" aria-pressed={category === 'all'} onClick={() => set({ category: 'all' })}>전체</button>
            {CATEGORIES.map(c => (
              <button key={c.id} className="chip cat-chip" aria-pressed={category === c.id} onClick={() => set({ category: c.id })} style={{ ['--c' as string]: c.color }}>
                <Sticker art={CAT_ART[c.id]} size={26} />{c.name}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="모집 상태">
            {STATUS.map(([v, l]) => <button key={v} aria-pressed={status === v} onClick={() => set({ status: v })}>{l}</button>)}
          </div>
        </div>

        <div className="result-bar" aria-live="polite" ref={results} tabIndex={-1}>
          {res.loading ? <span>찾는 중…</span> : res.error ? null : <span><b className="num">{list.length}</b>개의 체험단{filtered ? '을 찾았어요' : ''}</span>}
          {filtered && <button className="link" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={() => { setText(''); navigate(path, { replace: true, keepScroll: true }); }}>조건 초기화</button>}
        </div>

        {res.loading && !res.data ? (
          <ul className="xgrid" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <li key={i}><div className="skel-card"><div className="skel" style={{ aspectRatio: '4/3' }} /><div className="skel" style={{ height: 18, width: '50%' }} /><div className="skel" style={{ height: 24 }} /><div className="skel" style={{ height: 16, width: '70%' }} /></div></li>)}</ul>
        ) : res.error ? (
          <ErrorBox message={res.error.message} onRetry={() => { if (fail) set({ demoError: '' }); else res.reload(); }} />
        ) : list.length === 0 ? (
          <Empty pose="discover" title="이 길에는 아직 보물이 없어요" action={<button className="btn btn-sm" onClick={() => { setText(''); navigate(path, { replace: true, keepScroll: true }); }}>모든 체험단 보기</button>}>
            검색어나 조건을 바꿔 다른 섬을 탐험해 보세요.
          </Empty>
        ) : (
          <ul className={'xgrid' + (res.loading ? ' is-refreshing' : '')}>
            {visible.map(c => 'venue' in c
              ? <li key={c.venue.id}><VisitCard item={c} query={query} /></li>
              : <li key={c.id}><ExperienceCard c={c} applied={applied[c.id] ?? 0} /></li>)}
          </ul>
        )}
        {!res.error && res.data && pageCount > 1 && <nav className="catalog-pager" aria-label="체험단 페이지">
          <button className="btn btn-sm" disabled={page === 1} onClick={() => changePage(page - 1)}>← 이전</button>
          <select className="select select-sm" aria-label="페이지 선택" value={page} onChange={e => changePage(Number(e.target.value))}>
            {Array.from({ length: pageCount }, (_, i) => <option key={i} value={i + 1}>{i + 1} / {pageCount}</option>)}
          </select>
          <button className="btn btn-sm" disabled={page === pageCount} onClick={() => changePage(page + 1)}>다음 →</button>
        </nav>}
        <p className="tiny muted" style={{ marginTop: 24 }}>표시된 체험단은 모두 데모 예시예요. 오류 화면은 <a className="link" href="?demoError=1" onClick={e => { e.preventDefault(); set({ demoError: '1' }); }}>여기</a>에서 확인할 수 있어요.</p>
      </div>
    </>
  );
}
