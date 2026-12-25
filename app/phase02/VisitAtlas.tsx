import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { MapItem } from '../api/demo';

type Point = { x:number; y:number };
const city = { x:0, y:0, width:800, height:560 };
const project = ({venue:v}:MapItem) => ({x:(v.longitude-126.77)*1900, y:(37.716-v.latitude)*2000});
const district = ({venue:v}:MapItem) => v.region.sigungu || v.address.match(/[가-힣]+구(?=\s|$)/)?.[0] || '서울';
const number = (i:number) => String(i+1).padStart(2, '0');

function bounds(points:Point[]) {
  const xs = points.map(p=>p.x), ys = points.map(p=>p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  const width = Math.max(24, Math.max(...xs)-x), height = Math.max(24, Math.max(...ys)-y);
  return {x:(x+Math.max(...xs))/2-width*.65, y:(y+Math.max(...ys))/2-height*.65, width:width*1.3, height:height*1.3};
}

// Give every pin its own touch target, including stores at the same address.
// A fine leader connects each displaced label to its projected location.
function place(points:Point[], frame:typeof city, width:number, height:number, wide:boolean) {
  const cols = Math.max(1,Math.floor(width/(wide?72:46)));
  const rows = Math.max(Math.ceil(points.length/cols),Math.floor(height/46),1);
  const cells = Array.from({length:cols*rows},(_,i)=>({x:(i%cols+.5)*width/cols,y:(Math.floor(i/cols)+.5)*height/rows}));
  return points.map(p=>{
    const x = (p.x-frame.x)*width/frame.width, y = (p.y-frame.y)*height/frame.height;
    const cost = (slot:Point) => (slot.x-x)**2+(slot.y-y)**2;
    const best = cells.reduce((a,b)=>cost(a)<=cost(b)?a:b);
    cells.splice(cells.indexOf(best),1);
    return {x,y,pin:best};
  });
}

export function VisitAtlas({items,selectedId,onSelect}:{items:MapItem[];selectedId:string|null;onSelect:(id:string)=>void}) {
  const [area,setArea] = useState('');
  const [size,setSize] = useState({width:0,height:0});
  const canvas = useRef<HTMLDivElement>(null);
  const chooser = useRef<HTMLSelectElement>(null);
  const pattern = useId().replace(/:/g,'');
  const groups = useMemo(()=>{
    const map = new Map<string,MapItem[]>();
    for (const item of items) {
      const name = district(item);
      if (!map.has(name)) map.set(name,[]);
      map.get(name)!.push(item);
    }
    return [...map].sort(([a],[b])=>a.localeCompare(b,'ko'));
  },[items]);
  const active = groups.find(([name])=>name===area);
  const selected = items.find(v=>v.venue.id===selectedId);
  const selectedArea = selected && district(selected);
  useEffect(()=>{ if(selectedArea) setArea(selectedArea); },[selectedArea,selectedId]);
  useEffect(()=>{
    const box = canvas.current;
    if (!box) return;
    const measure = ()=>setSize({width:box.clientWidth,height:box.clientHeight});
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return ()=>observer.disconnect();
  },[]);
  const entries = active ? active[1].map(it=>({name:it.venue.name,key:it.venue.id,point:project(it),count:1}))
    : groups.map(([name,list])=>({name,key:name,count:list.length,
      point:list.map(project).reduce((p,v)=>({x:p.x+v.x/list.length,y:p.y+v.y/list.length}),{x:0,y:0})}));
  const points = entries.map(e=>e.point);
  const frame = active ? bounds(points) : city;
  const wide = !active && size.width>=560;
  const pins = place(points,frame,size.width,size.height,wide);
  const choose = (id:string) => { if(active) onSelect(id); else {setArea(id); chooser.current?.focus({preventScroll:true});} };
  const chosen = (id:string) => active ? selectedId===id : selectedArea===id;
  const describe = (i:number) => entries[i].name+(active?' 선택':' '+entries[i].count+'곳 확대');
  return <div className="visit-atlas" role="region" aria-label="서울 방문형 매장 약도">
    <div className="va-head">
      <strong>서울 매장 약도</strong>
      <select aria-label="약도 확대 지역" ref={chooser} value={active?.[0]??''} onChange={e=>setArea(e.target.value)}>
        <option value="">서울 전체 ({items.length})</option>
        {groups.map(([name,list])=><option key={name} value={name}>{name} ({list.length})</option>)}
      </select>
      {active&&<button className="btn btn-sm" type="button" onClick={()=>{setArea('');chooser.current?.focus();}}>전체 보기</button>}
      <span>위치를 간략히 표시한 약도예요. 길찾기는 매장 상세에서 확인하세요.</span>
    </div>
    <div className="va-body">
      <div className="va-canvas" ref={canvas} role="group" aria-label={active?'매장 선택':'자치구 확대'}>
        <svg aria-hidden="true" viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`} preserveAspectRatio="none">
          <defs><pattern id={pattern} width="38" height="38" patternUnits="userSpaceOnUse"><path d="M38 0H0V38" fill="none" stroke="var(--grape)" strokeOpacity=".14"/></pattern></defs>
          <rect width="800" height="560" fill={`url(#${pattern})`}/>
          <path fill="var(--mint-l)" d="M0 0H800V54L610 95L530 16L385 111L344 66L285 158L214 111L90 134L0 91ZM0 446L140 410L199 527L373 465L498 538L618 421L800 506V560H0Z"/>
          <path d="M-10 145Q105 200 208 279T357 374Q394 381 468 340T602 330Q658 356 703 289T820 214" stroke="var(--sky)" strokeWidth="19" fill="none"/>
          <g stroke="var(--ink-2)" strokeWidth="3"><path d="M151 265l21-29m145 139 11-30m77 32-12-29m113 6-8-27m106 33 9-27m96-15-26-24"/></g>
          <g stroke="var(--mint)" strokeWidth="5" fill="none"><path d="M45 117l19-29 18 29m-7 0 30-51 31 51M683 473l24-36 20 36m-11 0 16-24 18 24"/></g>
        </svg>
        <svg aria-hidden="true">{pins.map(({x,y,pin},i)=><g key={entries[i].key}>
          <line x1={x} y1={y} x2={pin.x} y2={pin.y} stroke="var(--grape-d)" strokeDasharray="3 2"/>
          <circle cx={x} cy={y} r="4" fill="var(--grape-d)"/>
        </g>)}</svg>
        {size.width>0&&pins.map(({pin},i)=><button key={entries[i].key} type="button" className="btn va-pin"
          aria-pressed={chosen(entries[i].key)} aria-label={describe(i)} title={describe(i)}
          style={{left:pin.x,top:pin.y}} onClick={()=>choose(entries[i].key)}>
          {wide?entries[i].name:<span className="num">{number(i)}</span>}
        </button>)}
      </div>
      <div className="va-index">
        <strong aria-live="polite">{active?active[0]+' 매장 '+entries.length+'곳':'자치구 선택'}</strong>
        <ol>{entries.map(({name,key,count},i)=><li key={key}><button type="button" className="btn"
          aria-pressed={chosen(key)} onClick={()=>choose(key)}>
          <span className="num">{number(i)}</span>{name}{!active&&<small>{count}곳</small>}
        </button></li>)}</ol>
      </div>
    </div>
  </div>;
}
