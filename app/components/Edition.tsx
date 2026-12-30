// Creative preview for the develop catalogue only. No sample is added to the
// application catalogue, member profile, review system or stamp ledger.
import { useEffect, useState, useRef, type ReactNode } from 'react';
import { Link, navigate, useLocation } from '../router';
import { useSession } from '../api/hooks';
import { Masthead } from '../art/FrontPage';
import { Mascot } from '../art/Mascot';
import { Modal } from './ui';
import { EditionMap } from './EditionMap';
import morning from '../art/edition/morning.webp';
import bag from '../art/edition/bag.webp';
import clay from '../art/edition/clay.webp';
import visit from '../art/edition/visit.webp';
import delivery from '../art/edition/delivery.webp';
import beauty from '../art/edition/beauty.webp';
import food from '../art/edition/food.webp';
import living from '../art/edition/living.webp';
import fashion from '../art/edition/fashion.webp';
import tech from '../art/edition/tech.webp';
import premier from '../art/edition/premier.webp';
import toast from '../art/edition/toast.webp';
import tint from '../art/edition/tint.webp';
import rice from '../art/edition/rice.webp';
import lamp from '../art/edition/lamp.webp';
import audio from '../art/edition/audio.webp';

const asset=(path:string)=>new URL(path,import.meta.url).href;
const guide = '/members/#membership';
const shortcuts = [
  ['방문형',visit,'?kind=visit'], ['배송형',delivery,'?kind=delivery'],
  ['뷰티',beauty,'?category=beauty'], ['푸드',food,'?category=food'],
  ['리빙',living,'?category=living'], ['패션',fashion,'?category=fashion'],
  ['테크',tech,'?category=tech'], ['프리미어',premier,guide],
] as const;
const kinds = {all:'전체',visit:'방문형',delivery:'배송형'};
const slides = [
  [morning,'SEOUL   /   SEONGSU','성수에서 만난','느린 아침','방문형','?kind=visit&q=성수'],
  [bag,'STYLE   /   DAILY','매일 손이 가는','나의 가방','패션','?category=fashion'],
  [clay,'LOCAL   /   YEONNAM','흙으로 빚는','오후','방문형','?kind=visit&q=연남'],
  [lamp,'LIVING   /   HOME','하루를 닫는','따스한 빛','리빙','?category=living'],
  [audio,'TECH   /   SOUND','온전히 나만의','소리','테크','?category=tech'],
] as const;
type Pick = {name:string; image:string; kind:'visit'|'delivery'; quota:number; days:number};
// Retain hearts saved from the previous cover in this tab.
const previousCover:Pick[] = [
  {name:'매일 드는 가방',image:bag,kind:'delivery',quota:10,days:5},
  {name:'흙으로 빚는 오후',image:clay,kind:'visit',quota:6,days:3},
];
const samples:Pick[] = [
  {name:'성수 프렌치토스트',image:toast,kind:'visit',quota:10,days:2},
  {name:'로지 립 틴트',image:tint,kind:'delivery',quota:30,days:5},
  {name:'연남 스테이크 덮밥',image:rice,kind:'visit',quota:12,days:4},
  {name:'플리츠 테이블 램프',image:lamp,kind:'delivery',quota:15,days:6},
  {name:'무선 헤드폰',image:audio,kind:'delivery',quota:10,days:7},
];

const paths = {
  arrow:'M5 12h14m-7-7 7 7-7 7', chevron:'m9 5 7 7-7 7', down:'m5 9 7 7 7-7',
  menu:'M2 5h20M2 12h20M2 19h20', search:'M20.5 20.5 16 16M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Z',
  heart:'M12 21C9 18 2 14 2 8a5.3 5.3 0 0 1 10-2 5.3 5.3 0 0 1 10 2c0 6-7 10-10 13Z',
  pin:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  picks:'M3 5h14v14H3zM21 7v10M3 15l5-5 4 4 2-2 3 3',
};
function Icon({name}:{name:keyof typeof paths}) {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" stroke="currentColor"
    fill="none" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function Categories({menu=false}:{menu?:boolean}) {
  return <nav aria-label={menu?'카테고리 목록':'카테고리 바로가기'} className={menu?'ed-menu':'ed-shortcuts'}>
    {shortcuts.map(([title,img,query])=>{
      const body=<>{!menu&&<img alt="" src={asset(img)}/>}{title}</>;
      return query===guide ? <a key={title} href={guide}>{body}</a> :
        <Link key={title} to={'/experiences'+query}>{body}</Link>;
    })}
    {menu&&<div className="ed-mobile-links">
      <Link to="/explore">보물지도</Link><Link to="/my/stickerbook">스티커북</Link>
      <Link to="/rewards">리워드샵</Link><Link to="/brands">브랜드 제휴 ↗</Link>
    </div>}
  </nav>;
}

// Keep the preview's hearts isolated even when switching explorers in this tab.
function useFavorites() {
  const key='stampee.preview.hearts.'+(useSession()?.id ?? 'guest');
  const [,refresh]=useState(0);
  useEffect(()=>{
    const update=()=>refresh(x=>x+1);
    window.addEventListener('edition:change',update);
    return ()=>window.removeEventListener('edition:change',update);
  },[]);
  const saved = [...previousCover,...samples].filter(p=>{
    try { return sessionStorage.getItem(key+'.'+p.name)==='1'; }
    catch { return false; }
  });
  function toggle(p:Pick) {
    try {
      if(saved.includes(p)) sessionStorage.removeItem(key+'.'+p.name);
      else sessionStorage.setItem(key+'.'+p.name,'1');
      window.dispatchEvent(new Event('edition:change'));
    } catch { /* Browser storage is optional in this visual preview. */ }
  }
  return {saved,toggle};
}

export function EditionHeader({account}:{account:ReactNode}) {
  const [menu,setMenu]=useState(false);
  const [showSaved,setShowSaved]=useState(false);
  const {saved,toggle}=useFavorites();
  const user=useSession();
  const trigger=useRef<HTMLButtonElement>(null);
  const {full}=useLocation();
  useEffect(()=>setMenu(false),[full]);
  useEffect(()=>{
    if(!menu)return;
    function close(e:Event) {
      if(e.target instanceof Node && !trigger.current?.parentElement?.contains(e.target))setMenu(false);
    }
    function key(e:KeyboardEvent) {
      if(e.key==='Escape'){setMenu(false);trigger.current?.focus();}
    }
    document.addEventListener('pointerdown',close);
    document.addEventListener('focusin',close);
    document.addEventListener('keydown',key);
    return ()=>{
      document.removeEventListener('pointerdown',close);
      document.removeEventListener('focusin',close);
      document.removeEventListener('keydown',key);
    };
  },[menu]);
  return <header className="ed-header">
    <div className="ed-wrap">
      <div className="ed-top">
        <Link className="ed-logo" to="/" aria-label="STAMPEE 스탬피 홈"><Masthead/><sup>™</sup></Link>
        <form className="ed-search" role="search" onSubmit={e=>{
          e.preventDefault();
          const q=String(new FormData(e.currentTarget).get('q')??'').trim();
          navigate('/experiences'+(q?'?q='+encodeURIComponent(q):''));
        }}>
          <input type="search" name="q" maxLength={100} aria-label="체험단 검색어" placeholder="어떤 체험을 찾으세요?"/>
          <button aria-label="체험단 검색"><Icon name="search"/></button>
        </form>
        <div className="ed-tools">
          <Link to="/experiences?view=map&region=near" aria-label="내 주변"><Icon name="pin"/><span>내 주변</span></Link>
          <button type="button" className="ed-saved" onClick={()=>setShowSaved(true)} aria-label={'찜한 체험단 '+saved.length+'개'}>
            <Icon name="heart"/>{!!saved.length&&<b>{saved.length}</b>}
          </button>
          <div className="ed-account">{user ? account :
            <Link to="/login?next=%2Fmy" aria-label="마이 로그인">
              <span className="quick-face"><Mascot pose="joy" size={48}/></span>마이<Icon name="down"/>
            </Link>}
          </div>
        </div>
      </div>
      <div className="ed-nav">
        <div className="ed-categories">
          <button ref={trigger} type="button" aria-label="카테고리" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}>
            <Icon name="menu"/><span>카테고리</span>
          </button>
          {menu&&<Categories menu/>}
        </div>
        <nav className="ed-main-nav" aria-label="주 메뉴">
          <Link to="/experiences">체험단 찾기</Link>
          <Link to="/experiences?kind=visit">방문형</Link>
          <Link to="/experiences?kind=delivery">배송형</Link>
          <a href={guide}>프리미어</a>
        </nav>
        <nav className="ed-extra" aria-label="탐험과 제휴">
          <Link to="/explore">보물지도</Link><Link to="/my/stickerbook">스티커북</Link>
          <Link to="/rewards">리워드샵</Link><Link to="/brands">브랜드 제휴 ↗</Link>
        </nav>
      </div>
    </div>
    {showSaved&&<Modal title="찜한 체험단" className="ed-dialog" onClose={()=>setShowSaved(false)}>
      {saved.length ? saved.map(p=><div key={p.name} className="ed-saved-item">
        <img src={asset(p.image)} alt=""/><div><strong>{p.name}</strong><br/>{kinds[p.kind]} · {p.quota}명 모집</div>
        <button type="button" className="btn btn-sm" aria-label={p.name+' 찜 해제'} onClick={()=>toggle(p)}>해제</button>
      </div>) : <p>체험단 사진의 하트를 누르면 여기에 모아 볼 수 있어요.</p>}
      <p className="small muted">시안에 표시된 체험단은 예시이며 찜은 이 탭에만 저장돼요.</p>
    </Modal>}
  </header>;
}

function Cover() {
  const [index,setIndex]=useState(0);
  const [image,tag,first,second,caption,path]=slides[index];
  const move=(step:number)=>setIndex(i=>(i+step+slides.length)%slides.length);
  return <section className="ed-hero" aria-label="추천 체험단" aria-roledescription="슬라이드">
    <Link className={'ed-slide'+(index?' ed-secondary':'')} to={'/experiences'+path}>
      <img src={asset(image)} alt=""/>
      <div className="ed-copy" aria-live="polite">
        <small>{tag}</small><h1>{first}<br/>{second}</h1>
        <span>{caption} 체험단 보기 <Icon name="arrow"/></span>
      </div>
    </Link>
    <div className="ed-pager">
      <button type="button" className="ed-prev" aria-label="이전 배너" onClick={()=>move(-1)}><Icon name="chevron"/></button>
      <span>0{index+1} / 0{slides.length}</span>
      <button type="button" className="ed-next" aria-label="다음 배너" onClick={()=>move(1)}><Icon name="chevron"/></button>
    </div>
  </section>;
}

const coverTabs = [
  {id:'picks',label:'오늘의 추천',icon:'picks'},
  {id:'near',label:'내 주변',icon:'pin'},
] as const;
type CoverTab = typeof coverTabs[number]['id'];

function EditionCover() {
  const [compact,setCompact] = useState(()=>matchMedia('(max-width:799px)').matches);
  const [tab,setTab] = useState<CoverTab>(()=>history.state?.editionTab==='near'?'near':'picks');

  function select(next:CoverTab) {
    setTab(next);
    // Returning from a venue detail restores the tab without adding a history step.
    history.replaceState({...history.state,editionTab:next},'');
  }

  useEffect(()=>{
    const screen = matchMedia('(max-width:799px)');
    function resize() {
      // Keep keyboard focus in a visible panel when rotating a device.
      const panel = document.activeElement?.closest('.ed-panel');
      if(screen.matches && panel) select(panel.id==='ed-panel-near'?'near':'picks');
      setCompact(screen.matches);
    }
    screen.addEventListener('change',resize);
    return ()=>screen.removeEventListener('change',resize);
  },[]);

  function panelProps(id:CoverTab) {
    return {
      id:'ed-panel-'+id, className:'ed-panel', hidden:compact && tab!==id,
      role:compact?'tabpanel':undefined, 'aria-labelledby':compact?'ed-tab-'+id:undefined,
    };
  }
  return <div className="ed-cover">
    {compact && <div className="ed-tabs" role="tablist" aria-label="체험단 탐색">
      {coverTabs.map(({id,label,icon},i)=><button key={id} type="button" className="btn" role="tab"
        id={'ed-tab-'+id} aria-controls={'ed-panel-'+id} aria-selected={tab===id} tabIndex={tab===id?0:-1}
        onClick={()=>select(id)} onKeyDown={e=>{
          if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
          e.preventDefault();
          const next = e.key==='Home' ? 'picks' : e.key==='End' ? 'near' : coverTabs[1-i].id;
          select(next);
          document.getElementById('ed-tab-'+next)?.focus();
        }}>
        <Icon name={icon}/>{label}
      </button>)}
    </div>}
    <div {...panelProps('picks')}><Cover/></div>
    <div {...panelProps('near')}><EditionMap active={!compact || tab==='near'}/></div>
  </div>;
}

export function Edition({children}:{children:ReactNode}) {
  const {saved,toggle}=useFavorites();
  const [pick,setPick]=useState<Pick|null>(null);
  const [order,setOrder]=useState('featured');
  const k=useLocation().query.get('kind');
  const kind=k==='visit'||k==='delivery' ? k : 'all';
  const list=samples.filter(p=>kind==='all'||p.kind===kind);
  if(order==='deadline')list.sort((a,b)=>a.days-b.days);
  if(order==='size')list.sort((a,b)=>b.quota-a.quota);
  function tile(p:Pick) {
    return <article className="ed-tile">
      <button className="ed-open" type="button" onClick={()=>setPick(p)}>
        <span className="ed-photo"><img src={asset(p.image)} alt=""/>
          <b className="ed-deadline">D-{p.days}</b>
        </span>
        <strong>{p.name}</strong>
        <span className="ed-info">{kinds[p.kind]} · {p.quota}명 모집</span>
        <span className="sr-only">체험단 시안 보기</span>
      </button>
      <button type="button" className="ed-heart" aria-pressed={saved.includes(p)}
        aria-label={p.name+' 찜'} onClick={()=>toggle(p)}><Icon name="heart"/></button>
    </article>;
  }
  return <div className="ed-home">
    <div className="ed-wrap">
      <EditionCover/>
      <Categories/>
      <section aria-labelledby="ed-title">
        <div className="ed-heading">
          <h2 id="ed-title">지금 모집 중인 체험단</h2>
          <div className="ed-filters" role="group" aria-label="체험 방식">
            {Object.entries(kinds).map(([key,label])=>
              <button type="button" data-kind={key} key={key} aria-pressed={key===kind}
                onClick={()=>navigate(key==='all'?'/':'/?kind='+key,{replace:true,keepScroll:true})}>{label}</button>)}
          </div>
          <label className="ed-sort">
            <select aria-label="체험단 정렬" value={order} onChange={e=>setOrder(e.target.value)}>
              <option value="featured">추천순</option><option value="deadline">마감 임박순</option><option value="size">모집 인원순</option>
            </select><Icon name="down"/>
          </label>
          <Link to={'/experiences'+(kind==='all'?'':'?kind='+kind)}>전체보기 <span>＋</span></Link>
        </div>
        <ul className="ed-grid">{list.map(p=><li key={p.name}>{tile(p)}</li>)}</ul>
        <p className="ed-note">디자인 미리보기 · 위 캠페인과 모집 정보는 예시입니다.</p>
      </section>
    </div>
    <section className="front ed-remaining" aria-label="기존 체험단 목록">
      <h2 className="ed-wrap">더 많은 체험단</h2>
      {children}
    </section>
    {pick&&<Modal title={pick.name} className="ed-dialog" onClose={()=>setPick(null)}>
      <img className="ed-detail-photo" alt="" src={asset(pick.image)}/>
      <p><b>{kinds[pick.kind]}</b> · {pick.quota}명 모집 · D-{pick.days}</p>
      <p className="small muted">디자인 시안용 예시입니다. 기존 체험단 목록에서 다른 모집을 볼 수 있어요.</p>
      <Link className="btn" to={'/experiences?kind='+pick.kind}>{kinds[pick.kind]} 체험단 둘러보기 →</Link>
    </Modal>}
  </div>;
}
