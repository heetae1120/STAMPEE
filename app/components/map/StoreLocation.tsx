import { useEffect, useRef, useState } from 'react';
import { buildingAddress, findStore } from '../../map/address';
import { loadNaverMaps } from '../../map/naverSdk';

type Picker = (lat: number, lng: number) => void;
export function StorePreview({latitude,longitude,onPick}:{latitude?:number;longitude?:number;onPick?:Picker}) {
  const ref = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    let dispose: (()=>void) | undefined;
    setFailed(false);
    // Do not create maps for every collapsed record in the directory.
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e=>e.isIntersecting)) return;
      observer.disconnect();
      loadNaverMaps().then(maps => {
        if (!alive) return;
        const hasPin = latitude !== undefined && longitude !== undefined;
        const center = hasPin ? new maps.LatLng(latitude, longitude) : new maps.LatLng(36.3,127.8);
        const map = new maps.Map(el, {center,zoom:hasPin?18:7,scrollWheel:false,zoomControl:true});
        const pin = hasPin ? new maps.Marker({position:center,map}) : null;
        const listener = pick.current && maps.Event.addListener(map,'click',(e:{coord:{lat:()=>number;lng:()=>number}}) => {
          if (alive) pick.current?.(e.coord.lat(), e.coord.lng());
        });
        dispose = () => {
          if (listener) maps.Event.removeListener(listener);
          pin?.setMap(null);
          map.destroy?.();
        };
      }).catch(() => { if (alive) setFailed(true); });
    });
    observer.observe(el);
    return () => { alive = false; observer.disconnect(); dispose?.(); };
  }, [latitude,longitude]);
  return <div>
    <div ref={ref} style={{height:300,width:'100%'}} role="region" aria-label="매장 위치 미리보기" hidden={failed}/>
    {failed && <p role="status">지도를 불러오지 못했어요. 네이버 지도에서 주소와 좌표를 대조해 주세요.</p>}
  </div>;
}

type LocationFields = { address: string; latitude: string; longitude: string };
type Props = {
  initial?: Partial<Record<keyof LocationFields,string|number>>;
  label?: string;
  onChange?: (value: LocationFields)=>void;
};

export function StoreLocation({initial,label='매장 주소',onChange}:Props) {
  const [fields,setFields] = useState<LocationFields>(()=>({
    address:String(initial?.address??''),latitude:String(initial?.latitude??''),longitude:String(initial?.longitude??''),
  }));
  const [pending,setPending] = useState(false);
  const [message,setMessage] = useState('');
  const [picking,setPicking] = useState(false);
  const seq = useRef(0);
  useEffect(()=>()=>{seq.current++;},[]);
  function change(next:LocationFields) {
    seq.current++;
    setPending(false);
    setMessage('');
    if (fields.address !== next.address) setPicking(false);
    setFields(next);
    onChange?.(next);
  }
  async function search() {
    const id = ++seq.current;
    setPending(true);
    setMessage('');
    try {
      const point = await findStore(fields.address);
      if (seq.current !== id) return;
      change({address:fields.address,latitude:String(point.latitude),longitude:String(point.longitude)});
      setMessage(point.roadAddress+' · 매장 위치를 확인해 주세요.');
    } catch {
      if (seq.current === id) {
        setPending(false);
        setMessage('주소를 확인할 수 없어요. 도로명과 건물 번호를 확인하거나 네이버 지도에서 확인한 좌표를 직접 입력해 주세요.');
      }
    }
  }
  const {address,latitude,longitude}=fields;
  const valid = +latitude>=33 && +latitude<=38.7 && +longitude>=124.5 && +longitude<=131.9;
  return <div className="store-location"  style={{display:'grid',gap:'var(--s-3)',gridColumn:'1 / -1',minWidth:0}}>
    <label>{label}<input className="input" name="address" required value={address}
      placeholder="시·군·구, 도로명, 건물 번호, 층"
      onChange={e=>change({address:e.target.value,latitude:'',longitude:''})}/></label>
    <div className="row-btns">
      <button type="button" className="btn btn-sm" disabled={!address.trim()||pending} onClick={search}>
        {pending?'위치 찾는 중…':'주소로 핀 찾기'}
      </button>
      <button type="button" className="btn btn-sm" disabled={!address.trim()} aria-pressed={picking}
        onClick={()=>setPicking(!picking)}>{picking?'위치 선택 끝내기':'지도에서 직접 찍기'}</button>
      {address.trim() && <a className="btn btn-sm" href={'https://map.naver.com/p/search/'+encodeURIComponent(buildingAddress(address))} target="_blank" rel="noreferrer">네이버 지도에서 대조 ↗</a>}
    </div>
    {message&&<span className="small" role="status">{message}</span>}
    <div className="form-2">
      <label>위도<input className="input" name="latitude" type="number" step="any" min="33" max="38.7" required value={latitude} onChange={e=>change({...fields,latitude:e.target.value})}/></label>
      <label>경도<input className="input" name="longitude" type="number" step="any" min="124.5" max="131.9" required value={longitude} onChange={e=>change({...fields,longitude:e.target.value})}/></label>
    </div>
    {picking && <span className="small">지도를 확대하고 매장 건물을 누르세요. 핀을 옮기면 좌표도 바뀝니다.</span>}
    {(valid || picking) && <StorePreview key={String(picking)}
      latitude={valid ? +latitude : undefined} longitude={valid ? +longitude : undefined}
      onPick={picking ? (lat,lng)=>{
        if (lat<33 || lat>38.7 || lng<124.5 || lng>131.9) {
          setMessage('국내 매장 위치를 선택해 주세요.');
          return;
        }
        change({...fields,latitude:lat.toFixed(7),longitude:lng.toFixed(7)});
      } : undefined}/>}
  </div>;
}
