import { useMemo, useRef, useState } from 'react';
import type { MapItem } from '../api/demo';
import { NaverExperienceMap } from '../components/map/NaverExperienceMap';
import places from '../data/seoul-samples.json';

// Pages only. These historical observations have no campaign, brand or application.
const samples = places.map(place => {
  const { name, category, address, district, lat, lng, placeId } = place;
  const item: MapItem = {
    campaigns: [],
    venue: {
      id: 'sample-' + (placeId ?? name), brandId: '', name,
      category: category === 'restaurant' ? 'restaurant' : 'cafe',
      region: { sido: '서울', sigungu: district }, address, roadAddress: address,
      latitude: lat, longitude: lng, isVerified: false, verificationStatus: 'demo', mapApproved: false, demo: true,
    },
  };
  const url = placeId ? 'https://map.naver.com/p/entry/place/' + placeId
    : 'https://map.naver.com/p/search/' + encodeURIComponent(name + ' ' + district);
  return { ...place, item, url };
});
const districts = [...new Set(samples.map(p => p.district))].sort((a, b) => a.localeCompare(b, 'ko'));

function Place({ place }: { place: typeof samples[number] }) {
  return <>
    <span className="small">{place.category === 'cafe' ? '카페' : '식당'} · {place.district}</span>
    <strong>{place.name}</strong>
    <span className="small">{place.address}</span>
    <span className="small muted">방문자 리뷰 {place.reviews.toLocaleString('ko-KR')}건 · {place.month.replace('-', '.')} 자료</span>
  </>;
}

export default function SeoulSampleMap() {
  const [district, setDistrict] = useState('');
  const [type, setType] = useState('');
  const [id, select] = useState<string | null>(null);
  const map = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const results = useMemo(() => samples.filter(p =>
    (!district || district === p.district) && (!type || type === p.category)), [district, type]);
  const items = useMemo(() => results.map(p => p.item), [results]);
  const current = results.find(p => p.item.venue.id === id);

  function show(value: string) {
    select(value);
    if (matchMedia('(max-width: 1000px)').matches) map.current?.scrollIntoView({ block: 'center' });
    else requestAnimationFrame(() => list.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }));
  }

  return <div className="wrap xmap-page">
    <aside className="xmap-side" aria-label="테스트 매장 검색">
      <div className="xmap-filters">
        <div className="xmap-row">
          <select className="select select-sm" aria-label="자치구" value={district} onChange={e => { select(null); setDistrict(e.target.value); }}>
            <option value="">서울 전체</option>
            {districts.map(d => <option key={d}>{d}</option>)}
          </select>
          <select className="select select-sm" aria-label="업종" value={type} onChange={e => { select(null); setType(e.target.value); }}>
            <option value="">전체 업종</option>
            <option value="restaurant">식당</option>
            <option value="cafe">카페</option>
          </select>
        </div>
        <span className="small">네이버 방문자 리뷰 5,000건 이상 · 구별 업종당 최대 5곳. 과거 공개 자료 기준으로 현재 리뷰 수와 영업 여부는 달라질 수 있어요.</span>
        <strong aria-live="polite">테스트 매장 {results.length}곳</strong>
      </div>
      <ul className="xmap-list" ref={list}>
        {results.map(p => <li key={p.item.venue.id}>
          <button className="sample-place" onClick={() => show(p.item.venue.id)} aria-pressed={id === p.item.venue.id}>
            <Place place={p} />
          </button>
        </li>)}
      </ul>
    </aside>
    <section className="xmap-main" ref={map} aria-label="서울 테스트 매장">
      {items.length ? <NaverExperienceMap items={items} selectedId={id} onSelect={show}
        fitKey={district + type} label="서울 식당·카페 위치" /> :
        <div className="xmap-fallback" role="status">이 조건으로 확인된 테스트 매장이 없어요.</div>}
      {current && <div className="xmap-sheet sample-place">
        <Place place={current} />
        <div className="xmap-row">
          <a href={current.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">네이버 지도에서 보기 ↗</a>
          <button className="btn btn-sm" onClick={() => select(null)}>닫기</button>
        </div>
      </div>}
    </section>
  </div>;
}
