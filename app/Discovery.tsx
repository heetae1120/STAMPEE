import {useEffect,useState,type ReactNode} from 'react';
import {useLocation} from './router';
import {Loader} from './components/ui';
import {SupportContact} from './components/SupportContact';

type Page={robots:string;title:string;description:string;path:string;url:string;card:string;modified?:string;paragraphs:string[];
 links:{path:string;label:string}[];questions?:{q:string;a:string}[]};
const from=(doc:Document):Page|null=>JSON.parse(doc.getElementById('discovery')?.textContent||'null');
const selector='link[rel="canonical"],meta[property^="og:"],meta[name="twitter:card"],meta[name="description"],script[type="application/ld+json"],#discovery';
const isPublic=/^\/(?:$|about$|how-it-works$|brands$|explore$|policies$|faq$|products$|experiences(?:\/|$)|guides(?:\/|$)|(?:categories|regions|places|partners)\/)/;
export function Discovery({children}:{children:ReactNode}){
 const {path,full}=useLocation();
 const [current,set]=useState(()=>from(document));
 const page=current?.path===path?current:null;
 const [failed,fail]=useState('');
 useEffect(()=>{
   const target=location.pathname.replace(/\/+$/,'')||'/';
   if(from(document)?.path===target)return;
   document.head.querySelectorAll(selector).forEach(n=>n.remove());
   const robots=document.querySelector('meta[name="robots"]')!;
   robots.setAttribute('content','noindex,nofollow');
   if(!isPublic.test(path))return;
   const abort=new AbortController();
   fetch(target,{signal:abort.signal}).then(async res=>{
     if(!res.ok)throw Error();
     const doc=new DOMParser().parseFromString(await res.text(),'text/html');
     if(abort.signal.aborted)return;
     const model=from(doc);
     if(!model||model.path!==target)throw Error();
     doc.head.querySelectorAll(selector).forEach(n=>document.head.append(n.cloneNode(true)));
     document.title=doc.title;
     if(!location.search)robots.setAttribute('content',model.robots);
     set(model);fail('');
   }).catch(()=>{if(!abort.signal.aborted)fail(path)});
   return ()=>abort.abort();
 },[path]);
 const dedicated=/^\/(faq|products|guides|regions|places|partners|categories)(\/|$)/.test(path);
 return <>
  {dedicated?(page?<Article key={path} page={page}/>:failed===path?<p role="alert">페이지를 찾을 수 없어요.</p>:<Loader/>):children}
  {page&&<aside className="wrap discovery" aria-label="더 둘러보기">
    <nav aria-label="탐험 안내"><a href="/guides">이용 가이드</a><a href="/products">모집 상품과 비용</a><a href="/faq">자주 묻는 질문</a>
     {path==='/experiences'&&<a href="/explore">지역·분류별 탐색</a>}
    </nav>
    {['/explore'].includes(path)&&<nav aria-label="지역 및 카테고리">{page.links.map(l=><a key={l.path} href={l.path}>{l.label}</a>)}</nav>}
    <Share key={full} page={page}/>
  </aside>}
 </>;
}
function Article({page:p}:{page:Page}){
 const [term,search]=useState('');
 const questions=p.questions?.filter(({q,a})=>(q+a).includes(term.trim()));
 return <article className="wrap discovery">
  <h1 className="h1">{p.title}</h1>
  <p className="lead">{p.description}</p>
  {p.path==='/faq'&&<SupportContact faq/>}
  {p.modified&&<time dateTime={p.modified}>게시 {new Date(p.modified).toLocaleDateString('ko-KR')}</time>}
  {p.paragraphs.map((v,i)=><p key={i}>{v}</p>)}
  {questions&&<><label>질문 검색<input className="input" type="search" value={term} onChange={e=>search(e.target.value)}/></label>
   {!questions.length&&<p role="status">검색 결과가 없어요.</p>}
   {questions.map(({q,a},i)=><details key={q+i} className="faq-item" open={!!term}><summary>{q}</summary><p>{a}</p></details>)}</>}
  <nav aria-label="관련 체험과 가이드">{p.links.map(l=><a href={l.path} key={l.path}>{l.label}</a>)}</nav>
  <a className="btn btn-primary" href={p.path==='/products'?'/brands':'/experiences'}>{p.path==='/products'?'브랜드 모집 절차 보기':'체험단 찾기'}</a>
 </article>;
}
// Requires a separately reviewed SDK loader, registered domain and user action.
export function kakaoShare(sdk:{Share:{sendDefault:(args:object)=>void}},p:Page){
 sdk.Share.sendDefault({objectType:'feed',content:{title:p.title,description:p.description,imageUrl:p.card,link:{webUrl:p.url,mobileWebUrl:p.url}}});
}
function Share({page:p}:{page:Page}){
 const [message,set]=useState('');
 async function share(copy:boolean){
   const url=location.origin+p.path;
   try{
     if(copy){await navigator.clipboard.writeText(url);set('주소를 복사했어요.')}
     else await navigator.share({title:p.title,url});
   }catch(e){if((e as Error).name!=='AbortError')set('공유 주소 '+url)}
 }
 return <div className="discovery-share">
   <button className="btn" onClick={()=>share(true)}>URL 복사</button>
   {typeof navigator.share==='function'&&<button className="btn" onClick={()=>share(false)}>공유하기</button>}
   <span role="status">{message}</span>
 </div>;
}
