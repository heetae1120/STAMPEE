import { useState } from 'react';
import { examples, visitUrl } from '../data/seoul-map';
import { Link } from '../router';

// A small neighbourhood guide for the Seongsu edition. The dot is the
// projected shop location. Offset its callout so adjacent shops remain tappable.
const layout: [string, number, number][] = [
  ['블루보틀 성수 카페', 235, 44], ['서울앵무새', 124, 44],
  ['제스티살룬 성수', 68, 100], ['밀도 성수점', 165, 142],
  ['타코튜즈데이 성수 본점', 272, 147], ['규카츠정 성수점', 462, 106],
  ['옹근달', 402, 204], ['소문난성수감자탕', 547, 215],
];
const places = layout.flatMap(([name, x, y]) => {
  const venue = examples.find(item => item.venue.name === name)?.venue;
  if (!venue) return [];
  const px = (venue.longitude - 127.0387) * 32000;
  const py = (37.5508 - venue.latitude) * 260 / .0102;
  return [{ venue, x, y, px, py }];
});
const filters = { all: '전체', cafe: '카페', restaurant: '맛집' };
type Type = keyof typeof filters;
const position = (x: number, y: number) => ({ left: x / 640 * 100 + '%', top: (y + 54) / 314 * 100 + '%' });

function SeongsuPlan() {
  return <>
    <svg className="ed-plan" viewBox="0 -54 640 314" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="ed-block" width="103" height="71" patternUnits="userSpaceOnUse" patternTransform="rotate(14)">
          <path fill="var(--neutral-l)" d="M0 0h103v71H0z"/>
          <path fill="var(--paper-line)" opacity=".55" d="M3 3h20v10H3zM28 3h11v25H28zM4 17h18v10H4zM47 26h25v11H47zM78 3h19v33H78zM4 51h33v14H4zM45 48h15v17H45zM68 48h31v8H68z"/>
          <path fill="none" stroke="white" strokeWidth="2.4" d="M0 0h103v71H0zM0 31h42m0-31v71m0-29h61M75 0v42M0 48h42m23-6v29"/>
        </pattern>
        <pattern id="ed-lanes" width="53" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(-33)">
          <rect width="53" height="48" fill="var(--neutral-l)"/>
          <path d="M0 0h53v48H0zM0 29h53M28 0v29" fill="none" stroke="white" strokeWidth="2.2"/>
          <path d="M5 4h18v9H5zM34 5h12v20H34zM5 34h41v8H5z" fill="var(--paper-line)" opacity=".45"/>
        </pattern>
      </defs>
      <rect x="0" y="-54" width="640" height="314" fill="url(#ed-block)"/>
      <path d="M0 -54H264L216 71L188 181L0 168Z" fill="url(#ed-lanes)"/>
      <path d="M-4 11L76 -54H-4ZM55 -54Q73 -30 124 -27L199 -54" fill="var(--info-bd)"/>
      <path d="M0 144L37 116L117 162L138 200L165 223L147 260H0Z" fill="var(--ok-bd)"/>
      <path d="M-8 186Q27 189 59 151L95 172L81 196L109 236L98 262H0Z" fill="var(--ok)" opacity=".18"/>
      <path d="M2 210Q24 190 46 213T98 213T137 235M33 132L49 153L31 196L83 240M10 172Q27 163 47 161L84 188L69 208L29 246" stroke="white" strokeWidth="3" opacity=".8" fill="none"/>
      <path d="M98 172l-13 7-8 28 17-7 13-20Z" fill="var(--info-bd)"/>
      <path d="M338 -54L431 -54L412 -13L397 12L330 0Z M586 27l28 7-5 25-30-7Z M332 186l31 8-5 20-30-7Z" fill="var(--ok-bd)"/>
      <g stroke="white" fill="none">
        <path strokeWidth="5" d="M23 159L199 41L241 6 M56 126L146 260 M109 91L169 178 M360 -54L278 260M465 -54L387 260M610 -54L530 260M198 129L645 242M237 8L640 111M158 193L425 260M29 -17L136 141"/>
        <path strokeWidth="10" d="M265 -60Q218 61 208 110L177 260M-4 86L60 52L137 7L227 -60M-10 156L39 123L78 111L148 131L302 170L651 259M552 -60L502 164L475 260M57 -60L98 -4L203 66L301 100L650 184"/>
      </g>
      <path d="M0 -32L74 20L117 39L209 69L275 92L554 157L649 180" stroke="var(--ok)" strokeWidth="4.5" opacity=".8" fill="none"/>
      <path d="M267 -54Q215 95 192 182L164 272" fill="none" stroke="var(--warn)" opacity=".78" strokeWidth="4"/>
      <g fill="white" stroke="var(--ok)" strokeWidth="3">
        <circle cx="275" cy="92" r="5"/><circle cx="554" cy="157" r="5"/>
        <circle cx="192" cy="182" r="5" stroke="var(--warn)"/>
      </g>
    </svg>
    <div className="ed-labels" aria-hidden="true">
      <span style={position(289, 72)}>뚝섬역</span><span style={position(551, 133)}>성수역</span>
      <span style={position(194, 202)}>서울숲역</span><span style={position(36, 183)}>서울숲</span>
      <span style={position(400, 43)}>성수동</span>
    </div>
  </>;
}

function PlaceSymbol({ cafe }: { cafe: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9"
    strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
    <path d={cafe ? 'M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 9h1.5a3 3 0 0 1 0 6H17M6 5V3m4 2V3m4 2V3M3 21h15'
      : 'M4 3v6a3.5 3.5 0 0 0 7 0V3M7.5 3v18M19 21V3c-3 2-4 5-4 11h4'}/>
  </svg>;
}

export function EditionMap() {
  const [type, setType] = useState<Type>('all');
  const [id, setId] = useState('');
  const visible = places.filter(p => type === 'all' || p.venue.category === type);
  const chosen = visible.find(p => p.venue.id === id) ?? visible[0];
  const query = new URLSearchParams({kind:'visit', district:'성동구'});
  if (type !== 'all') query.set('type', type);

  return <section className="ed-local" aria-label="성수 체험지도">
    <div className="ed-geography">
      <SeongsuPlan/>
      <div className="ed-mapbar">
        <h2>성수 체험지도</h2>
        <div className="ed-local-filter" role="group" aria-label="성수 매장 종류">
          {(Object.keys(filters) as Type[]).map(key => <button key={key} type="button" data-type={key}
            aria-pressed={type === key} onClick={() => { setType(key); setId(chosen?.venue.id ?? ''); }}>{filters[key]}</button>)}
        </div>
        <Link className="ed-local-all" to={visitUrl(query)} aria-label="성동구 전체 지도 보기">
          <span>전체 지도</span>
          <svg width="18" height="18" stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 4h6v6M4 14v6h6M20 4l-6 6m-4 4-6 6"/>
          </svg>
        </Link>
      </div>
      <svg className="ed-locations" viewBox="0 -54 640 314" preserveAspectRatio="none" aria-hidden="true">
        {visible.map(p => <g key={p.venue.id} onClick={() => setId(p.venue.id)} color={p===chosen?'var(--grape)':'var(--ink)'}>
          <line x1={p.px} y1={p.py} x2={p.x} y2={p.y} stroke="transparent" strokeWidth="16" strokeLinecap="round"/>
          <line x1={p.px} y1={p.py} x2={p.x} y2={p.y} stroke="currentColor" strokeWidth="1.4"/>
          <circle cx={p.px} cy={p.py} r="4" fill="currentColor" stroke="white" strokeWidth="1.5"/>
        </g>)}
      </svg>
      {visible.map(p => <button type="button" key={p.venue.id} data-id={p.venue.id} className="ed-place"
        style={position(p.x,p.y)} onClick={() => setId(p.venue.id)} aria-pressed={p===chosen}
        aria-label={p.venue.name + ' 선택'} title={p.venue.name}>
        <PlaceSymbol cafe={p.venue.category==='cafe'}/>
      </button>)}
      <a className="ed-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer"
        title="매장 위치 자료 · 소상공인시장진흥공단, 행정안전부, Overture Maps, © OpenStreetMap 기여자 (ODbL)">약도 · © OpenStreetMap</a>
    </div>
    {chosen ? <Link className="ed-local-detail" to={visitUrl(query,chosen.venue.name)}>
      <span aria-live="polite" aria-atomic="true">
        <span className="ed-venue"><strong>{chosen.venue.name}</strong><span className="ed-example">모집 예시</span></span>
        <small>{chosen.venue.address}</small>
      </span>
      <b>상세 보기 <span aria-hidden="true">→</span></b>
    </Link> : <p>이 조건에 맞는 매장이 없어요.</p>}
  </section>;
}
