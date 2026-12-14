import * as Atlas from './press/Atlas';
import * as Field from './press/Field';
import * as Parade from './press/Parade';
import {Guide,Arrow} from './press/Print';

export const places=[
  ['맛있는 마을','골목을 채운 빵 냄새','제철 과일 타르트와 오늘의 드립 커피를 맛보고, 가장 좋아하는 조합을 기록해 보세요.'],
  ['라이프스타일 숲','나무 그늘 아래의 오후','작은 소풍 가방에 돗자리와 책 한 권을 챙겨 느린 오후를 보내 보세요.'],
  ['뷰티의 섬','향기의 기록'],
  ['홈데코 정원','창가의 작은 정원'],
  ['패션 거리','오래 입는 옷'],
  ['테크 항구','산책의 소리']
];
export function Landmark({art,id}){
  const pair={d:Atlas,e:Field,f:Parade}[art];
  const Place=id===0?pair.Cafe:pair.Grove;
  return <svg viewBox="0 0 400 320" className="landmark" aria-hidden="true">
    <g filter={art==='f'?'url(#line)':undefined}><Place/></g>
  </svg>;
}
function Sea({art}){
  const route={
    d:'M99 595Q260 630 324 553C420 380 52 458 243 224S461 289 585 182S830 27 774 147S292 390 657 490',
    e:'M99 595C284 652 230 511 324 553S406 368 243 224Q432 75 585 182Q696 266 774 147C887 34 291 68 424 329Q475 490 657 490',
    f:'M99 595Q319 665 324 553C342 401 11 459 243 224C415 4 495 4 585 182S736 240 774 147Q834 250 564 345C435 388 500 580 657 490'
  }[art];
  return <svg className="sea" viewBox="0 0 900 700" preserveAspectRatio="none" aria-hidden="true">
    {art!=='f'&&<g stroke="currentColor" fill="none">
      <path d="M0 175H900M0 350H900M0 525H900M225 0V700M450 0V700M675 0V700" opacity=".22" strokeWidth="1.3"/>
      {[225,450,675].map(x=>[175,350,525].map(y=><path key={x+'-'+y} d={`M${x-8} ${y}h16m-8-8v16`} strokeWidth="2"/>))}
    </g>}
    <path className="trail" fill="none" stroke={art==='e'?'#a23d20':'currentColor'} strokeWidth={art==='d'?4:3.8}
      strokeDasharray={art==='e'?'14 6 3 6':'7 11'} strokeLinecap="round" d={route}/>
    <path className="compactTrail" fill="none" stroke={art==='e'?'#a23d20':'currentColor'} strokeWidth="4"
      strokeDasharray={art==='e'?'14 6 3 6':'7 11'} strokeLinecap="round"
      d="M153 595Q345 635 288 483C234 355 55 386 234 203Q454 36 576 245Q643 325 747 154C860-27 436 100 450 350Q459 516 666 497"/>
    {[[402,118],[166,518],[309,593],[705,257],[131,119],[61,378],[514,604],[828,397],[621,105],[361,399]].map(([x,y],i)=>
      <path key={x} transform={`translate(${x} ${y})`} fill="none" stroke="currentColor" strokeWidth={art==='e'?2:3}
        d={art==='d'?'M-13 1l7-8 7 8 7-8 7 8':i%2===0?'M-14 3q6-5 14 4 5-11 14-11':'M-17-3q7 9 15 0 8 9 17 0m-26 8q6 6 12 0'}/>)}
    <g transform="translate(66 70)" stroke="currentColor" fill="none" strokeWidth="2">
      <circle r="29"/><path d="M-41 0h82M0-42v84"/>
      <path d="M-9 12L0-36 9 12 0 5Z" fill="currentColor" transform="rotate(23)"/>
    </g>
    <text x="77" y="29" fontSize="16" fill="currentColor" fontWeight="750">N</text>
    {art==='e'&&<path d="M299 0V700M599 0V700" stroke="#7c6344" opacity=".22" strokeWidth="2" strokeDasharray="6 3"/>}
  </svg>;
}

export function Map({art,choose,pick}){
  return <div className="map" aria-label="여섯 지역의 보물지도" role="group">
    <Sea art={art}/>
    <span className="corner">동네 산책도</span>
    {places.map(([name],i)=><button key={name} className={'site zone'+i}
      onClick={()=>choose(i)} aria-pressed={pick===i} aria-label={name}>
      {i<2&&<Landmark art={art} id={i}/>}
      <span className="caption"><b>0{i+1}</b> {name}</span>
    </button>)}
    <Guide pose="flag"/>
  </div>
}
export function Directory({art,pick,choose,album}){
  const [name,headline,story]=places[pick];
  return <aside className="directory">
    <h1>보물지도</h1>
    <ol aria-label="지역 범례">
      {places.map(([name],i)=><li key={name}>
        <button aria-pressed={pick===i} onClick={()=>choose(i)}>
          <span>0{i+1}</span>{name}</button>
      </li>)}
    </ol>
    <div aria-live="polite" className="story">
      <div className="placeTitle">0{pick+1}　/　{name}</div>
      <h2>{headline}</h2>
      <p>{story||'이번 호에는 맛있는 마을과 라이프스타일 숲의 이야기를 실었어요.'}</p>
      <button className="link" onClick={story?album:()=>choose(0)}>{story?'수집첩 펼치기':'첫 번째 섬 보기'}<Arrow/></button>
    </div>
  </aside>
}
