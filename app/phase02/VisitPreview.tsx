import {useEffect,useState} from 'react';
import {Link, navigate} from '../router';
import {Sticker} from '../art/Sticker';
import {StateView, Skeleton} from '../components/system';
import {naverPlace, visitId, visitLink, type Visit} from './visits';

export const previewEnabled = __HOSTED__ && location.origin==='https://stampy-staging.onrender.com' &&
  !!document.querySelector('meta[name="stampee-preview-visits"][content="yes"]');
let request:Promise<Visit[]>|undefined;
function loadVisits() {
  return request ??= fetch('/assets/staging-visits.json',{credentials:'omit'}).then(async res=>{
    if(!res.ok) throw Error();
    const data=await res.json();
    if(!Array.isArray(data) || !data.length) throw Error();
    return data as Visit[];
  }).catch(error=>{ request=undefined; throw error; });
}
export function useVisits(active:boolean) {
  const enabled=previewEnabled&&active;
  const [list,setList]=useState<Visit[]>();
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(!enabled)return;
    let alive=true;
    loadVisits().then(rows=>{if(alive){setFailed(false);setList(rows);}},()=>{if(alive)setFailed(true);});
    return ()=>{alive=false;};
  },[enabled,attempt]);
  const status = !enabled||list ? null : failed
    ? <StateView kind="error" compact title="방문형 예시를 불러오지 못했어요" actions={<button type="button" className="btn" onClick={()=>{setFailed(false);retry(n=>n+1);}}>다시 시도</button>}/>
    : <Skeleton rows={2} block/>;
  return {list:enabled?list:undefined,status};
}

const kind=(v:Visit)=>v.category==='cafe'?'카페':'식당';
function Artwork({v}:{v:Visit}) {
  const art=v.category==='cafe'?(/베이커리|빵|도넛/.test(v.name)?'bread':/케이크|디저트/.test(v.name)?'cake':'cup')
    : /면|국수|라멘|우동|짬뽕/.test(v.name)?'noodle':'bowl';
  return <div className={'visit-art visit-'+v.category} aria-hidden="true">
    {v.photo?<img className="visit-photo" alt="" src={v.photo} loading="lazy"/>:
     v.logo?<img className="visit-logo" alt="" src={v.logo} loading="lazy"/>:<Sticker art={art} size={88} tilt={-8}/>}
    <span className="visit-label">방문형 예시</span>
  </div>;
}

function VisitCard({v,query,home=false}:{v:Visit;query:URLSearchParams;home?:boolean}) {
  const H=home?'h3':'h2';
  return <article className="xcard visit-card">
    <Artwork v={v}/>
    <div className="xcard-body">
      <p className="xcard-brand">{v.district} · {kind(v)}{v.distanceKm!=null && ' · '+v.distanceKm.toFixed(1)+'km'}</p>
      <H className="xcard-title"><Link className="stretched" to={visitLink(query,{visit:v.name})}>{v.name}</Link></H>
      <p className="visit-address">{v.address}</p>
      <div className="xcard-foot"><span>예시 모집 20명</span><span className="xcard-more">상세 보기 →</span></div>
    </div>
  </article>;
}

export function VisitSpotlight(){
  const {list,status}=useVisits(true);
  if(!list)return status;
  const featured=[list[0],list.find(v=>v.category==='cafe'&&v.logo), list.find(v=>v.name.includes('국수')),
    list.find(v=>v.category==='cafe'&&!v.logo)].filter((v):v is Visit=>!!v);
  const query=new URLSearchParams('kind=visit');
  return <section className="section visit-home" aria-labelledby="visit-title"><div className="wrap">
    <div className="featured-head">
      <div><h2 className="h2" id="visit-title">오프라인 체험단</h2>
        <p className="lead">서울 식당과 카페 {list.length}곳을 둘러보세요. 테스트용 예시로 실제 신청은 받지 않아요.</p></div>
      <div className="p2-row"><Link className="btn btn-sm" to="/experiences?kind=visit">전체 {list.length}곳 보기 →</Link>
        <Link className="btn btn-sm" to="/experiences?view=map">지도로 보기</Link></div>
    </div>
    <ul className="xgrid xgrid-scroll visit-grid">{featured.map(v=><li key={v.name}><VisitCard v={v} query={query} home/></li>)}</ul>
  </div></section>;
}

export function VisitDetail({list,query}:{list:Visit[];query:URLSearchParams}) {
  const v=list.find(row=>row.name===query.get('visit'));
  const back=visitLink(query,{visit:null});
  const returnLink=<Link className="btn btn-sm" to={back}>← {query.get('view')==='map'?'지도로':'목록으로'} 돌아가기</Link>;
  if(!v)return <StateView title="매장 예시를 찾을 수 없어요" actions={returnLink}/>;
  return <article className="visit-detail">
    {returnLink}
    <div className="p2-detail-head">
      <Artwork v={v}/>
      <div><p className="xcard-brand">서울 {v.district} · {kind(v)}</p>
        <h1 className="h1">{v.brief?.title??v.name}</h1>
        <p>{v.address}</p>
        <a className="btn btn-sm" href={naverPlace(v)} target="_blank" rel="noopener noreferrer">네이버 지도에서 보기<span className="sr-only"> (새 창)</span></a>
      </div>
    </div>
    <p className="notice info">모집 인원 20명은 예시예요. 실제 제휴, 신청, 예약, 보상 지급은 진행하지 않아요.</p>
    {v.brief&&<section><h2>체험 내용</h2><p>{v.brief.benefit}</p>
      <h2>리뷰 미션</h2><ul>{v.brief.mission.map(m=><li key={m}>{m}</li>)}</ul></section>}
    {v.reviews!=null&&v.month&&<p>방문자 리뷰 {v.reviews.toLocaleString('ko-KR')}건 · {v.month} 자료 기준</p>}
  </article>;
}

export function VisitControls({list,query}:{list:Visit[];query:URLSearchParams}){
  const districts=[...new Set(list.map(v=>v.district))].sort((a,b)=>a.localeCompare(b,'ko'));
  const update=(key:string,value:string)=>navigate(visitLink(query,{[key]:value,visitPage:null}),{keepScroll:true});
  return <div className="p2-row visit-controls">
    <label>방문 지역 <select aria-label="방문 지역" className="select select-sm" value={query.get('region')||''} onChange={e=>update('region',e.target.value)}>
      <option value="">서울 전체</option>
      {query.get('region')&&!districts.includes(query.get('region')!)&&<option>{query.get('region')}</option>}
      {districts.map(d=><option key={d}>{d}</option>)}
    </select></label>
    <label><input type="checkbox" checked={query.get('reviews')==='5000'} onChange={e=>update('reviews',e.target.checked?'5000':'')}/> 방문자 리뷰 5,000건 이상인 예시만</label>
  </div>;
}

export function VisitList({visits,query,selected,onSelect}:{visits:Visit[];query:URLSearchParams;selected:string|null;onSelect?:(id:string)=>void}){
  const pages=Math.ceil(visits.length/24);
  const page=Math.max(1,Math.min(pages,Math.trunc(Number(query.get('visitPage')))||1));
  const go=(n:number)=>visitLink(query,{visitPage:n>1?String(n):null});
  return <>
    <ul className="xgrid p2-results visit-grid">{visits.slice((page-1)*24,page*24).map(v=>
      <li key={v.name} aria-current={selected===visitId(v)||undefined}>
        <VisitCard v={v} query={query}/>
        {onSelect&&<button type="button" className="btn btn-sm" onClick={()=>onSelect(visitId(v))}>지도에서 선택<span className="sr-only"> · {v.name}</span></button>}
      </li>)}</ul>
    {pages>1&&<nav className="p2-row visit-pages" aria-label="방문형 매장 페이지">
      {page>1&&<Link className="btn btn-sm" to={go(page-1)}>이전</Link>}
      <label>페이지 <select aria-label="페이지" className="select select-sm" value={page} onChange={e=>navigate(go(Number(e.target.value)))}>
        {Array.from({length:pages},(_,i)=><option key={i} value={i+1}>{i+1} / {pages}</option>)}
      </select></label>
      {page<pages&&<Link className="btn btn-sm" to={go(page+1)}>다음</Link>}
    </nav>}
  </>;
}
