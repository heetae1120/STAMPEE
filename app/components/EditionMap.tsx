import { useEffect, useMemo, useRef, useState } from 'react';
import { mapExperiences, NEAR_KM, type MapItem } from '../api/demo';
import { useDemoState } from '../api/hooks';
import { campaignStatus } from '../data/catalog';
import { districts, examples, visitUrl } from '../data/seoul-map';
import { naverMapLink, type MapProblem } from '../map/naverSdk';
import { Link } from '../router';
import { EditionNaverMap, type Point } from './EditionNaverMap';

const filters = { all: '전체', cafe: '카페', restaurant: '맛집' };
type Filter = keyof typeof filters;
const fallback = {
  'auth-failed':'지도 연결 실패',
  'load-failed':'지도 로딩 실패',
  'no-key':'지도 준비 중',
};
const label = (item: MapItem) => {
  if (item.distanceKm === undefined) return item.venue.region.sigungu;
  return item.distanceKm < .1 ? '100m 이내' : item.distanceKm.toFixed(1) + 'km';
};

export function EditionMap({active}: {active: boolean}) {
  const state = useDemoState();
  const [started,setStarted] = useState(active);
  const [type,setType] = useState<Filter>(()=> {
    const previous=history.state?.mapRetry?.type;
    return previous==='cafe'||previous==='restaurant'?previous:'all';
  });
  const [district,setDistrict] = useState<string>(()=> {
    const previous=history.state?.mapRetry?.district;
    return districts.includes(previous)?previous:'성동구';
  });
  const [near,setNear] = useState<Point | null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [problem,setProblem] = useState<MapProblem | null>(null);
  const [list,setList] = useState(false);
  const [id,setId] = useState('');
  const request = useRef(0);

  function locate() {
    const token = ++request.current;
    setMessage('');
    setBusy(true);
    const fail = (error?: GeolocationPositionError) => {
      if (token !== request.current) return;
      setNear(null);
      setBusy(false);
      setMessage(error?.code === 1 ? '위치 권한을 허용하거나 지역을 선택해 주세요.' : '현재 위치를 확인하지 못했어요. 지역을 선택해 주세요.');
    };
    if (!navigator.geolocation) { fail(); return; }
    try {
      navigator.geolocation.getCurrentPosition(({coords}) => {
        if (token !== request.current) return;
        const round = (v: number) => Math.round(v * 1000) / 1000;
        setNear({lat:round(coords.latitude), lng:round(coords.longitude)});
        setBusy(false);
        setId('');
        setList(false);
      },fail,{timeout:10000,maximumAge:60000,enableHighAccuracy:false});
    } catch { fail(); }
  }

  // Don't start the SDK or query permission until the panel actually opens.
  // Retain the same map and user selection when switching tabs.
  useEffect(()=>{ if (active) setStarted(true); },[active]);
  useEffect(() => {
    if (!started) return;
    const retry = history.state?.mapRetry;
    if (retry) {
      const {mapRetry,...rest}=history.state;
      history.replaceState(rest,'');
      if (!retry.near) return;
    }
    const token = request.current;
    navigator.permissions?.query({name:'geolocation'}).then(grant => {
      if (request.current === token && grant.state === 'granted') locate();
    }).catch(() => { /* Some mobile browsers support only the explicit button. */ });
    return () => { request.current++; };
  }, [started]);

  function retryMap() {
    // An auth failure can invalidate the SDK for the whole document. Reload
    // on explicit request, retaining only the non-coordinate search choices.
    history.replaceState({...history.state,editionTab:'near',mapRetry:{district,type,near:!!near}},'');
    location.reload();
  }

  const results = useMemo(() => {
    const {items} = mapExperiences(state, {
      category:type, status:'all', examples, demo:true,
      ...(near ? {region:'near',near} : {district}),
    });
    // Scheduled campaigns must be open. A preview never displaces a live result.
    const open = items.filter(it => !it.venue.demo && it.campaigns.some(c => campaignStatus(c) === 'open'));
    return open.length ? open : items.filter(it => it.example || (it.venue.demo && it.venue.buildingPreview &&
      it.campaigns.some(c => campaignStatus(c) === 'open')));
  },[state,type,near,district]);
  // Keep the first map legible on a phone; the full district/search is one tap away.
  const shown = useMemo(() => results.slice(0,10),[results]);
  const index = Math.max(0,shown.findIndex(p => p.venue.id === id));
  const selected = shown[index];
  const pick = (i: number) => setId(shown[i].venue.id);
  const query = new URLSearchParams({kind:'visit'});
  if (near) query.set('region','near');
  else query.set('district',district);
  if (type !== 'all') query.set('type',type);
  const campaign = selected?.campaigns.find(c => campaignStatus(c) === 'open');
  const showList = !!problem || list;

  return <section className="ed-local" aria-label="내 주변 방문 체험단">
    <div className="ed-mapbar">
      <button type="button" className="ed-locate" onClick={locate} disabled={busy} aria-pressed={!!near} aria-label="내 위치에서 주변 체험단 찾기">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 0v4m0 16v4M0 12h4m16 0h4"/>
        </svg>
        {busy?'확인 중':'내 위치'}
      </button>
      <select className="ed-district" aria-label="방문 지역" value={near?'near':district} onChange={e=>{
        request.current++;
        setBusy(false); setNear(null); setMessage(''); setDistrict(e.target.value); setId('');
      }}>
        {near && <option value="near">반경 {NEAR_KM}km</option>}
        {districts.map(name=><option key={name}>{name}</option>)}
      </select>
      <div className="ed-local-filter" role="group" aria-label="매장 종류">
        {(Object.keys(filters) as Filter[]).map(key=><button key={key} type="button" data-type={key}
          aria-pressed={type===key} onClick={()=>{setType(key);setId('');}}>{filters[key]}</button>)}
      </div>
      <Link className="ed-local-all" to={visitUrl(query)} aria-label="전체 지도 보기">
        <span>전체 지도</span>
        <svg width="18" height="18" stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14 4h6v6M4 14v6h6M20 4l-6 6m-4 4-6 6"/>
        </svg>
      </Link>
    </div>
    {message && <div className="ed-location-message" role="status">{message}</div>}
    <div className="ed-geography">
      {started && !problem && <EditionNaverMap items={shown} near={near} selected={index} onSelect={pick} onProblem={setProblem}/>}
      {showList && <div className="ed-map-list" aria-label="체험단 매장 목록">
        <div className="ed-map-hint">
          <span role="status">{problem ? fallback[problem] : near ? '가까운 매장순' : district+' 방문 체험단'}</span>
          {problem && <button type="button" onClick={retryMap} aria-label="네이버 지도 다시 시도">다시 시도</button>}
          {problem && selected && <a href={naverMapLink(selected.venue)} target="_blank" rel="noopener noreferrer">네이버 지도 ↗</a>}
          {!problem && <button type="button" onClick={()=>setList(false)}>지도 보기</button>}
        </div>
        {shown.map((item,i)=><button type="button" key={item.venue.id} data-id={item.venue.id}
          aria-pressed={index===i} aria-label={item.venue.name+' 선택'} onClick={()=>pick(i)}>
          <b>{i+1}</b><span>{item.venue.name}</span><small>{label(item)}</small>
        </button>)}
      </div>}
      {!showList && !!shown.length && <button className="ed-view-list" type="button" onClick={()=>setList(true)}>목록 {shown.length}곳</button>}
    </div>
    {selected ? <div className="ed-chosen">
      <Link className="ed-local-detail" to={campaign ? '/experiences/'+campaign.slug : visitUrl(query,selected.venue.name)}>
        <span aria-live="polite" aria-atomic="true">
          <span className="ed-venue"><strong>{selected.venue.name}</strong>
            {selected.venue.demo && <span className="ed-example">모집 예시</span>}
          </span>
          <small>{near && <b>{label(selected)} · </b>}{selected.venue.address}</small>
        </span>
        <b>상세 보기 <span aria-hidden="true">→</span></b>
      </Link>
      {shown.length>1 && <div className="ed-map-steps">
        <button type="button" aria-label="이전 매장" onClick={()=>pick((index+shown.length-1)%shown.length)}>‹</button>
        <span>{index+1} / {shown.length}</span>
        <button type="button" aria-label="다음 매장" onClick={()=>pick((index+1)%shown.length)}>›</button>
      </div>}
    </div> : <div className="ed-local-empty" role="status">{near?'반경 '+NEAR_KM+'km 안에':district+'에'} 해당 체험단이 없어요. 지역이나 종류를 변경해 보세요.</div>}
  </section>;
}
