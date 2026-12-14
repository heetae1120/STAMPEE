import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import {Defs,Stamp,Sticker,Guide,Arrow} from './press/Print';
import {Map,Landmark,Directory,places} from './Map';
import cafe from '../../assets/hero-03/cafe.jpg';
import './preview.css';

const names={d:'Contemporary Graphic Atlas',e:'Analog Collectors Club',f:'Modern Illustrated World'};
const pages=['홈','보물지도','수집첩'];
function Header({art,switchTo,page,visit}){
  return <header>
    <button className="word" aria-label="스탬피 홈" onClick={()=>visit(0)}>{art==='f'?
      [...'Stampy'].map((ch,i)=><span key={i}>{ch}</span>):art==='e'?'Stampy':'STAMPY'}<sup>™</sup></button>
    <nav aria-label="메뉴">
      {pages.map((p,i)=><button key={p} onClick={()=>visit(i)} aria-current={page===i?'page':undefined}>{p}</button>)}
    </nav>
    <div className="chooser" role="group" aria-label="시안 비교">
      <span>시안 비교</span>
      {Object.entries(names).map(([key,label])=>
        <button key={key} aria-label={key.toUpperCase()+' '+label} title={label}
          aria-pressed={art===key} onClick={()=>switchTo(key)}>{key.toUpperCase()}</button>)}
    </div>
  </header>
}
function Intro({showMap}){
  return <div className="intro">
    <h1>취향을 따라<br/>동네 한 바퀴<span>.</span></h1>
    <p>새로운 곳을 체험하고 리뷰를 남겨요.<br/>스탬프와 스티커로 나만의 수집첩을 채워요.</p>
    <button className="link" onClick={()=>showMap(0)}>보물지도 펼치기<Arrow up/></button>
  </div>
}
function Index({choose}){
  return <div className="index">
    {places.slice(0,2).map(([label,head],i)=>
      <button key={label} onClick={()=>choose(i)}>
        <span>0{i+1}</span><b>{label}</b><span>{head}</span><Arrow up/>
      </button>)}
  </div>
}

function GraphicAtlas({choose}){
  return <main className="atlas">
    <div className="contents">
      <div className="compass" aria-hidden="true">
        <svg viewBox="0 0 85 85" fill="none" stroke="currentColor" strokeWidth="11">
          <path d="M42 1v83M1 42h83M13 13l59 59m0-59L13 72"/>
        </svg>
        <span>01 <i/> 06</span>
      </div>
      <Intro showMap={choose}/>
      <Index choose={choose}/>
    </div>
    <Map choose={choose} art="d"/>
  </main>
}

function Club({choose}){
  return <main className="club">
    <div className="binding">
      <div className="number"><Guide pose="idle"/>스탬피 여행 수집부 <i/> 제 01 호</div>
      <Intro showMap={choose}/>
      <Index choose={choose}/>
    </div>
    <div className="table">
      <div className="stationery">
        <button className="slip" onClick={()=>choose(1)}>
          <span>02 / 라이프스타일 숲</span>
          <Landmark id={1} art="e"/>
          <span aria-hidden="true"/>
        </button>
        <button className="photo" aria-label="01. 맛있는 마을" onClick={()=>choose(0)}>
          <img src={cafe} alt="햇살이 드는 테이블 위 크루아상과 커피"/>
        </button>
        <div className="ticket" aria-hidden="true">
          <b>Stampy</b>
          <span>성수 산책<br/>일일 승차권</span>
          <strong>01</strong>
          <i/>
        </div>
        <Stamp style="e"/>
        <Sticker style="e" i={0}/>
      </div>
    </div>
  </main>
}

function Promenade({choose}){
  return <main className="promenade">
    <Intro showMap={choose}/>
    <div className="view">
      <svg className="ground" viewBox="0 0 1440 460" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 226Q98 132 294 209T705 265Q906 290 1042 214T1440 174V460H0Z" fill="#15905d"/>
        <path d="M0 362Q211 210 458 326T907 311T1440 296V460H0Z" fill="#b9da50"/>
        <path d="M-20 427Q180 275 433 328Q724 422 944 302T1473 311" fill="none" stroke="#fffae8" strokeWidth="75"/>
        <path d="M-20 427Q180 275 433 328Q724 422 944 302T1473 311" fill="none" stroke="#17171b" strokeWidth="3" strokeDasharray="14 13"/>
        <g fill="none" stroke="#17171b" strokeWidth="5" strokeLinecap="round">
          {[[92,290],[512,279],[962,416],[1386,402],[1297,225],[67,450]].map(([x,y])=>
            <path key={x} transform={`translate(${x} ${y})`} d="M0 0l-12-12M6 1l1-17M14 0l10-10"/>)}
        </g>
      </svg>
      {[0,1,2].map(i=><svg className={'bird bird'+i} key={i} viewBox="0 0 60 30" aria-hidden="true">
        <path d="M4 11q21-5 26 13Q34 6 56 5" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/>
      </svg>)}
      {[0,1].map(id=><button key={id} className={'stop stop'+id} onClick={()=>choose(id)}>
        <Landmark art="f" id={id}/><span>0{id+1}　{places[id][0]} <Arrow up/></span>
      </button>)}
      <Guide pose="walk"/>
    </div>
  </main>
}

const labels={
  d:['교차로','산책 화살표','타원 문장'],
  e:['숲 우표','동네 카페','소나무 방패'],
  f:['걷는 컵','해바라기','산책새']
};
function Album({art,ink,punch,stuck,paste}){
  return <main className="album">
    <div className="book">
      <section className="leaf impression">
        <div className="folio">01　/　교환용</div>
        <h2>스탬프</h2>
        <p>리뷰 승인 후 모은 도장으로 리워드를 교환해요.</p>
        <div className={'printPad '+(ink?'printed':'')}><Stamp style={art}/></div>
        <button className="link" onClick={()=>punch(!ink)}>{ink?'도장 지우기':'도장 찍기'} <Arrow/></button>
      </section>
      <section className="leaf collection">
        <div className="folio">02　/　소장용</div>
        <h2>기념 스티커</h2>
        <p>스티커를 눌러 붙이거나 떼어 보세요.</p>
        <div className="decalRow">
          {labels[art].map((name,i)=><button className="decal" key={i}
            aria-pressed={stuck.includes(i)}
            onClick={()=>paste(stuck.includes(i)?stuck.filter(j=>j!==i):[...stuck,i])}>
            <Sticker style={art} i={i}/><span>{name}</span>
          </button>)}
        </div>
        <div className="result" aria-live="polite">붙인 스티커　{stuck.length} / 3</div>
      </section>
    </div>
    <small>시안 체험용입니다. 실제 계정에 적립하거나 저장하지 않아요.</small>
  </main>
}

function current(){
  const hash=location.hash.slice(1).split('/');
  return [Object.hasOwn(names,hash[0])?hash[0]:'d', ['home','map','book'].includes(hash[1])?['home','map','book'].indexOf(hash[1]):0];
}
function App(){
  const [[art,page],setRoute]=useState(current);
  const [pick,setPick]=useState(0);
  const [ink,punch]=useState(false);
  const [stuck,paste]=useState([0]);
  useEffect(()=>{
    const sync=()=>setRoute(current());
    addEventListener('hashchange',sync);
    return ()=>removeEventListener('hashchange',sync);
  },[]);
  useEffect(()=>{document.title='STAMPY · '+names[art]+' · '+pages[page]},[art,page]);
  const route=(style,tab)=>{
    location.hash=style+'/'+['home','map','book'][tab];
    setRoute([style,tab]);
    window.scrollTo(0,0);
  };
  const visit=i=>route(art,i);
  const choose=i=>{
    setPick(i);
    if(page!==1)visit(1);
  };
  const Cover={d:GraphicAtlas,e:Club,f:Promenade}[art];
  return <div className={'issue '+art} data-page={page}>
    <Defs/>
    <Header art={art} page={page} visit={visit} switchTo={s=>route(s,page)}/>
    <span className="sr" role="status">{names[art]} {pages[page]}</span>
    {page===0&&<Cover choose={choose}/>}
    {page===1&&<main className="openMap">
      <Map art={art} choose={choose} pick={pick}/>
      <Directory art={art} choose={choose} pick={pick} album={()=>visit(2)}/>
    </main>}
    {page===2&&<Album {...{art,ink,punch,stuck,paste}}/>}
  </div>
}
createRoot(document.getElementById('root')).render(<App/>);
