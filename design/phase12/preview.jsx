import {createRoot} from 'react-dom/client';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Mascot} from '../../app/art/Mascot';
import {directions, islands, visits, rewards} from './atlas';
import {frames} from './frames';
import './preview.css';

// The UI glyphs are controls. All scenes and collectibles come from the raster masters.
const paths = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  map: 'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15m6-12v15',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16.5 7.5l-3 6-6 3 3-6Z',
  menu:'M3 6h18M3 12h18M3 18h18',
  close:'M5 5l14 14M19 5 5 19',
  previous:'m15 5-7 7 7 7',
  next:'m9 5 7 7-7 7',
  up:'m5 15 7-7 7 7',
  bookmark:'M6 3h12v18l-6-4-6 4z',
  refresh:'M3 4v6h6M3 10a9 9 0 1 1 1.7 8',
  expand:'M3 9V3h6m6 0h6v6M9 21H3v-6m18 0v6h-6',
};
function Icon({name,size=20,filled=false}){
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
    stroke="currentColor" fill={filled?'currentColor':'none'} strokeLinecap="round"
    strokeLinejoin="round" strokeWidth="1.85"><path d={paths[name]}/></svg>;
}

function Piece({art, index, land=false, className=''}) {
  const group=land?'islands':'souvenirs';
  const [width,height,rects]=frames[art][group];
  const [x,y,w,h]=rects[index];
  return <span aria-hidden="true" className={'piece '+className} style={{
    aspectRatio:w+'/'+h,
    backgroundImage:'url('+directions[art][group]+')',
    backgroundSize:width*100/w+'% '+height*100/h+'%',
    backgroundPosition:x*100/(width-w)+'% '+y*100/(height-h)+'%',
  }}/>;
}

function go(id){
  const node=document.getElementById(id);
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'start'});
}
function Brand(){
  return <button className="brand" onClick={()=>go('home')} aria-label="스탬피 홈">
    <Mascot size={35} pose="flag"/><span>STAMPY</span>
  </button>;
}

function Header({art,choose,explore}){
  const [menu,setMenu]=useState(false);
  const toggle=useRef(null);
  const links=[['map','보물지도'],['experiences','체험단 찾기'],['album','스티커북'],['shop','리워드샵']];
  return <header onKeyDown={e=>{if(e.key==='Escape'){setMenu(false);toggle.current.focus()}}}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenu(false)}}>
    <div className="wrap topbar">
      <Brand/>
      <div className="compare" role="group" aria-label="디자인 시안 비교">
        <span>시안 비교</span>
        <div className="switcher">
          {Object.entries(directions).map(([key,d])=>
            <button key={key} aria-pressed={art===key} data-select={key}
              title={d.title} aria-label={key.toUpperCase()+' '+d.label}
              onClick={()=>{setMenu(false);choose(key)}}>{key.toUpperCase()}</button>)}
        </div>
      </div>
      <button className="burger" ref={toggle} aria-expanded={menu} aria-controls="nav"
        aria-label={menu?'메뉴 닫기':'메뉴 열기'} onClick={()=>setMenu(!menu)}><Icon name={menu?'close':'menu'} size={24}/></button>
      <nav id="nav" className={menu?'opened':''} aria-label="프리뷰 메뉴">
        {links.map(([id,label])=><button key={id} onClick={()=>{
          setMenu(false);
          if(id==='map')explore();else go(id);
        }}>{label}</button>)}
      </nav>
    </div>
  </header>;
}

function Hero({art,explore}){
  const d=directions[art];
  return <section id="home" tabIndex={-1} aria-labelledby="main-title" className="hero">
    <div className="wrap spread">
      <div className="copy">
        <div className="edition"><Icon name="compass" size={18}/>{d.title}</div>
        <h1 id="main-title">{d.first}<br/><em>{d.second}</em></h1>
        <p>마음에 드는 체험단을 찾아 리뷰를 남겨보세요.<br/>리뷰가 승인되면 스탬프와 스티커가 쌓여요.</p>
        <div className="actions">
          <button className="btn primary" onClick={explore}><Icon name="map"/>보물지도 펼치기</button>
          <button className="btn text" onClick={()=>go('experiences')}>체험단 찾기 <Icon name="arrow" size={18}/></button>
        </div>
      </div>
      <button className="scene" onClick={explore} aria-label="그림에서 보물지도 펼치기">
        <img key={art} src={d.hero} width="1536" height="1024" fetchPriority="high" alt={d.medium}/>
      </button>
    </div>
  </section>;
}

function Explorer({art,expanded,setExpanded,pick,select,showTrips}){
  const d=directions[art];
  const [ports,setPorts]=useState([]);
  useEffect(()=>{
    if(art==='c'&&expanded)setPorts(seen=>seen.includes(pick)?seen:[...seen,pick]);
  },[art,pick,expanded]);
  function step(delta){select((pick+delta+islands.length)%islands.length)}
  return <section className={'explorer '+(expanded?'unfold':'')} id="map" tabIndex={-1} aria-label="카테고리 보물지도">
    <div className="wrap">
      <div className="maphead">
        <h2><Icon name="compass" size={27}/>{expanded?'보물지도':art==='c'?'여섯 개의 기항지':art==='b'?'오늘의 목적지':'어디로 떠나볼까요?'}</h2>
        <button className="btn text fold" aria-expanded={expanded} aria-controls="islands"
          onClick={()=>setExpanded(!expanded)}>
          <Icon name={expanded?'up':'expand'} size={17}/>{expanded?'지도 접기':'전체 지도 보기'}
        </button>
      </div>
      <div className="terrain">
        <div id="islands" className="islands" style={expanded?{backgroundImage:'url('+d.sea+')'}:{}}>
          {islands.map(([name],i)=>
            <button className="island" key={name} aria-pressed={pick===i} onClick={()=>select(i)}>
              <Piece art={art} land index={i}/><span className="tag">{name}</span>
            </button>)}
          {expanded&&<button className="treasure" aria-label="보물상자에서 리워드샵 보기" onClick={()=>go('shop')}>
            <Piece art={art} index={8}/>
          </button>}
        </div>
        {expanded&&<div className="destination" aria-live="polite">
          <div className="index">{art==='c'?'Port No.':'ISLAND　/'} 0{pick+1}</div>
          <div className="showcase">
            {art==='b'&&<button aria-label="이전 섬" onClick={()=>step(-1)}><Icon name="previous"/></button>}
            <Piece key={pick} art={art} land index={pick} className="detail-art"/>
            {art==='b'&&<button aria-label="다음 섬" onClick={()=>step(1)}><Icon name="next"/></button>}
          </div>
          <div className="place">
            <h3>{islands[pick][0]}</h3>
            <p>{islands[pick][2]}</p>
            {art==='c'&&<div className="logbook" aria-label="기항지 방문 기록">
              <strong>들른 섬　{ports.length} / 6</strong>
              {ports.map(i=><Piece key={i} art={art} index={i}/>)}
            </div>}
          </div>
          <button className="btn primary" onClick={showTrips}>체험단 보기 <Icon name="arrow"/></button>
        </div>}
      </div>
    </div>
  </section>;
}

function Campaigns({filter,reset,detail}){
  const [saved,setSaved]=useState([]);
  const [more,setMore]=useState(false);
  const visible=filter===null?visits.slice(0,more?visits.length:4):visits.filter(v=>v.id===filter);
  return <section id="experiences" className="wrap section" aria-labelledby="trips-title" tabIndex={-1}>
    <div className="heading">
      <h2 id="trips-title">{filter===null?'눈길이 가는 체험단':islands[filter][0]+' 체험단'}<small>예시</small></h2>
      <button className="btn text" onClick={()=>{if(filter!==null)reset();setMore(filter!==null||!more)}}>
        {filter!==null||!more?'전체 보기':'접어 보기'}<Icon name={filter!==null||!more?'arrow':'up'} size={17}/>
      </button>
    </div>
    <div className="visits">
      {visible.map(v=>{
        const fav=saved.includes(v);
        return <article className="visit" key={v.title}>
          <button className="open" onClick={()=>detail(v)}>
            <img alt="" loading="lazy" src={v.photo}/>
            <span className="meta">{v.kind}　·　{v.area}</span>
            <strong>{v.title}</strong>
            <span>{v.benefit}</span>
          </button>
          <button className="save" aria-pressed={fav} aria-label={v.title+' 저장'} onClick={()=>
            setSaved(fav?saved.filter(entry=>entry!==v):[...saved,v])}>
            <Icon name="bookmark" filled={fav}/>
          </button>
        </article>
      })}
    </div>
  </section>;
}

function Journal({art,count,setCount}){
  const [attached,setAttached]=useState([0,2]);
  const [pressed,setPressed]=useState(false);
  const complete=count===6;
  const full=attached.length===6;
  const next=islands.findIndex((_,i)=>!attached.includes(i));
  return <section id="album" tabIndex={-1} className="journal" aria-label="스탬프와 스티커 체험">
    <div className="wrap entries">
      <div className="stamp">
        <h2>스탬프 카드</h2>
        <p>리뷰 승인으로 모은 스탬프는 리워드샵에서 사용해요.</p>
        <div className="ticket">
          <div className="counter"><span>STAMPY PASS</span><strong aria-live="polite">{count} 스탬프</strong></div>
          <div className="seals">
            {islands.map((_,i)=><span key={i} className={count>i?'inked':''}>
              {count>i?<><Piece art={art} index={6}/>
                {pressed&&count===i+1&&<Mascot pose="stamp" className="rubber" size={80}/>}</>:String(i+1).padStart(2,'0')}
            </span>)}
          </div>
        </div>
        <button className="btn primary" onClick={()=>{setPressed(true);setCount(complete?0:count+1)}}>
          {complete?'카드 비우기':'스탬프 찍어보기'} <Icon name={complete?'refresh':'arrow'}/>
        </button>
      </div>
      <div className="stickers">
        <h2>나의 스티커북</h2>
        <p>섬마다 다른 기념 스티커는 교환 후에도 남아요.</p>
        <div className="book">
          <Piece art={art} index={7}/>
          <div className="pages">
            {islands.map(([name,sticker],i)=>
              <button key={name} aria-label={sticker+' 스티커'} aria-pressed={attached.includes(i)}
                onClick={()=>setAttached(attached.includes(i)?attached.filter(v=>v!==i):[...attached,i])}>
                <Piece art={art} index={i}/>
              </button>)}
          </div>
        </div>
        <button className="btn light" onClick={()=>setAttached(full?[]:[...attached,next])}>
          {full?'다시 붙이기':'스티커 붙이기'} <span aria-live="polite">{attached.length} / 6</span>
        </button>
      </div>
    </div>
  </section>;
}

function Shop({art,count,detail}){
  return <section id="shop" tabIndex={-1} className="wrap section shop">
    <div className="chest"><Piece art={art} index={8}/></div>
    <div className="rewards">
      <h2>리워드샵 <small>미리보기</small></h2>
      <p>지금 찍어본 스탬프는 <b>{count}개</b>예요. 마음에 드는 선물을 골라보세요.</p>
      {rewards.map(([title,photo,cost])=><button className="reward" key={title}
        onClick={()=>detail({title,photo,cost})}>
        <img src={photo} alt="" loading="lazy"/><strong>{title}</strong>
        <span><Piece art={art} index={6}/>{cost}개</span><Icon name="arrow" size={18}/>
      </button>)}
    </div>
  </section>;
}

function Detail({item,close,count}){
  const ref=useRef(null);
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} aria-labelledby="details" onClose={close}
    onClick={e=>{if(e.target===ref.current)ref.current.close()}}>
    <div className="modal">
      <img src={item.photo} alt=""/>
      <button className="dismiss" aria-label="닫기" onClick={()=>ref.current.close()}><Icon name="close"/></button>
      <div className="info">
        <div className="meta">{item.cost?'리워드샵 · 스탬프 '+item.cost+'개':item.kind+' · '+item.area}</div>
        <h2 id="details">{item.title}</h2>
        <p>{item.cost?(count>=item.cost?'체험용 스탬프가 충분해요.':(item.cost-count)+'개를 더 찍으면 목표를 달성해요.'):item.benefit+' 제공 · 체험 후 리뷰 1건 작성'}</p>
        <p className="notice">디자인 시안입니다. 실제 신청이나 교환은 진행되지 않아요.</p>
      </div>
    </div>
  </dialog>;
}

function current(){
  const requested=new URLSearchParams(location.search).get('style')?.toLowerCase();
  return Object.hasOwn(directions,requested)?requested:'a';
}
function App(){
  const [art,setArt]=useState(current);
  const [expanded,setExpanded]=useState(false);
  const [pick,setPick]=useState(1);
  const [filter,setFilter]=useState(null);
  const [count,setCount]=useState(2);
  const [item,detail]=useState(null);
  const reveal=useRef(false);
  useEffect(()=>{
    const back=()=>setArt(current());
    addEventListener('popstate',back);
    return ()=>removeEventListener('popstate',back);
  },[]);
  useLayoutEffect(()=>{
    if (reveal.current){go('map');reveal.current=false}
  },[expanded]);
  function choose(key){
    if(key===art)return;
    if(location.protocol!=='file:')history.pushState({},'', location.pathname+'?style='+key);
    setArt(key);
  }
  function explore(){
    if(expanded)go('map');
    else {reveal.current=true;setExpanded(true)}
  }
  function showTrips(){
    setFilter(pick);
    requestAnimationFrame(()=>go('experiences'));
  }
  return <div className={'preview '+art}>
    <Header art={art} choose={choose} explore={explore}/>
    <main>
      <Hero art={art} explore={explore}/>
      <Explorer art={art} expanded={expanded} setExpanded={setExpanded} pick={pick}
        select={i=>{setPick(i);if(!expanded)explore()}} showTrips={showTrips}/>
      <Campaigns filter={filter} reset={()=>setFilter(null)} detail={detail}/>
      <Journal art={art} count={count} setCount={setCount}/>
      <Shop art={art} count={count} detail={detail}/>
    </main>
    <footer><div className="wrap"><Brand/><span>디자인 프리뷰 · 모든 체험과 적립은 예시이며 저장되지 않습니다.</span>
      <button className="btn text" onClick={()=>go('home')}>맨 위로 <Icon name="up"/></button></div></footer>
    {item&&<Detail item={item} count={count} close={()=>detail(null)}/>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
