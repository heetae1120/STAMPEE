import {authorized} from './activation.mjs';
import {answers} from '../app/data/answers.ts';
import {catalog} from './compliance/policies.mjs';
import {approvedMap,publicStates} from './campaigns.mjs';

const sections={
 '/':['STAMPEE 스탬피 · 체험단 찾기','경험을 모으는 가장 즐거운 모험. 브랜드를 직접 체험하고 솔직한 리뷰로 스탬프를 모으세요.'],
 '/about':['스탬피 소개','지역 매장과 제품을 발견하고, 직접 체험한 이야기를 나누는 리뷰 마케팅 플랫폼이에요.'],
 '/how-it-works':['체험단 이용 방법','무료 가입과 신청 후 선정되면 방문하거나 제품을 받아요. 리뷰 링크를 제출하고 검수 승인을 받으면 스탬프와 스티커를 받아요.'],
 '/explore':['보물지도 탐험','관심 있는 분야를 선택해 방문형 매장과 배송형 제품 체험을 찾아보세요.'],
 '/experiences':['모집 중인 체험단','방문 지역과 체험 혜택, 블로그·인스타그램 등 리뷰 채널을 확인하고 무료로 신청하세요.'],
 '/brands':['사장님과 브랜드를 위한 체험단 모집','사업자 인증부터 모집 조건 검토, 리뷰 검수와 결과 보고서까지 캠페인별로 운영해요.'],
 '/products':['체험단 모집 상품과 비용','매장 방문형과 제품 배송형은 제공 방식이 달라요. 인원과 기간, 채널에 따라 견적을 확인하세요. 운영 판매는 승인 대기 중이에요.'],
 '/faq':['자주 묻는 질문','회원가입과 체험단 신청, 스탬프 교환, 브랜드 모집과 환불 절차를 확인하세요.'],
 '/policies':['이용약관과 개인정보 처리방침','게시된 정책 버전과 적용일, 개인정보 처리 내용을 확인하세요.'],
 '/guides':['스탬피 이용 가이드','리뷰어 참여 방법과 사업자를 위한 캠페인 운영 안내를 읽어 보세요.']
};
const categories={cafe:'카페',restaurant:'맛집',beauty:'뷰티',culture:'문화',experience:'액티비티',offline:'공간',living:'생활',home:'홈데코',electronics:'전자제품',food:'식품',fashion:'패션',other:'기타',visit:'방문형',delivery:'배송형',editorial:'기자단',blog:'블로그',instagram:'인스타그램',youtube:'유튜브',shortform:'숏폼'};
const time=d=>new Date(d).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'});
const stamp=d=>new Date(d).toISOString();
const link=(path,label)=>({path,label});
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const json=v=>JSON.stringify(v).replaceAll('<','\\u003c');
export const searchable=p=>Object.hasOwn(sections,p)||/^\/(?:experiences|guides|partners|places|categories|regions)\/[^/]+$/.test(p);
export const canIndex=runtime=>runtime.mode==='production'&&authorized(runtime,'indexing')&&runtime.origin.startsWith('https://')&&!new URL(runtime.origin).hostname.endsWith('.github.io')&&process.env.SEARCH_INDEXING==='approved';
export const robots=(origin,on)=>on?['User-agent: *','Allow: /',...['api/','my','account','business','admin','login','signup','confirm','forgot','onboarding','checkout','rewards'].map(p=>'Disallow: /'+p),'Sitemap: '+origin+'/sitemap.xml'].join('\n'):'User-agent: *\nDisallow: /\n';
export function sitemap(pages,origin,on){
 const urls=on?[...pages.values()].filter(p=>p.index&&p.path===p.canonical).map(p=>'<url><loc>'+escape(origin+p.path)+'</loc>'+(p.modified?'<lastmod>'+p.modified+'</lastmod>':'')+'</url>'):[];
 return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.join('')+'</urlset>';
}
// Collapse a burst of anonymous page renders into one database transaction.
// Per server instance, public data only. Never cache past completion or error.
export function publicReader(load){
 let pending;
 return ()=>pending??=Promise.resolve().then(load).finally(()=>{pending=undefined});
}
export async function inventory(tx,now){
 const pages=new Map();
 function add(path,title,description,over={}){
   const page={path,title,description,canonical:path,index:true,links:[],paragraphs:[],image:'share',...over};
   pages.set(path,page);return page;
 }
 for(const [path,[title,description]] of Object.entries(sections))add(path,title,description);
 pages.get('/faq').questions=answers;
 pages.get('/guides').links.push(link('/how-it-works','체험단 신청부터 보상까지'),link('/products','브랜드 모집 비용 확인'));
 pages.get('/products').paragraphs=answers.slice(5,10).map(q=>q.q+' '+q.a);
 pages.get('/policies').paragraphs=(await catalog(tx)).map(p=>[p.title,p.version,p.effective_on,p.body].join(' · '));
 const groups=new Map();
 const campaigns=(await tx.query(`SELECT id,title,kind,category,channels,brand_id,venue_id,state,recruit_start,recruit_end,
   COALESCE(public_modified_at,published_at,created_at) AS modified,details->>'offer' AS offer,details->>'region' AS region,
   details->>'brand' AS brand,details->>'venue' AS venue,${approvedMap} AS mapped
   FROM campaigns c WHERE state=ANY($1) ORDER BY recruit_end,id`,[publicStates])).rows;
 for(const c of campaigns){
   const active=['scheduled','open'].includes(c.state)&&+new Date(c.recruit_end)>Date.parse(now);
   const state=!active?'모집 마감':c.state==='scheduled'||+new Date(c.recruit_start)>Date.parse(now)?'모집 예정':'모집 중';
   const desc=[c.region,c.offer,state,time(c.recruit_start)+' ~ '+time(c.recruit_end)+' (KST)',c.channels.map(k=>categories[k]).join(' · ')].filter(Boolean).join(' / ');
   const page=add('/experiences/'+c.id,c.brand+' · '+c.title,desc,{index:active,modified:stamp(c.modified)});
   if(!active)continue;
   const item=link(page.path,page.title+' · '+desc);
   pages.get('/experiences').links.push(item);
   if(pages.get('/').links.length<6)pages.get('/').links.push(item);
   function group(kind,key,name,code){
     const path='/'+kind+'/'+encodeURIComponent(key);
     if(!groups.has(path)){
       const g=add(path,name+' 체험단',name+'에서 만나는 체험 기회와 모집 일정입니다.',{code});
       groups.set(path,g);pages.get('/explore').links.push(link(path,g.title));
     }
     const g=groups.get(path);
     g.links.push(item);page.links.push(link(path,g.title));
   }
   if(c.region&&c.kind==='visit'&&/^[가-힣A-Za-z0-9 -]{1,40}$/.test(c.region))group('regions',c.region,c.region,c.region);
   for(const k of new Set([c.category,c.kind,...c.channels]))if(categories[k])group('categories',k,categories[k],k);
   if(c.brand_id)group('partners',c.brand_id,c.brand+' 브랜드');
   if(c.mapped&&c.venue)group('places',c.venue_id,c.venue+' 매장');
 }
 const published=(await tx.query(`SELECT published AS p,published_at FROM cms_entries WHERE status='published'
    AND published->>'kind' IN ('guide','faq') AND published->>'audience'='all'
    AND COALESCE((published->>'publish_until')::timestamptz,CASE WHEN NOT (published ? 'publish_until') THEN publish_until END,'infinity')>$1
    ORDER BY published_at DESC`,[now])).rows;
 for(const {p,published_at} of published){
   const paragraphs=p.body.flatMap(b=>b.items??[b.text]);
   if(p.kind==='faq'){pages.get('/faq').questions=[...pages.get('/faq').questions,{q:p.title,a:paragraphs.join(' ')}];continue}
   const s=p.seo,path='/guides/'+p.slug;
   const g=add(path,p.title,s.summary||paragraphs[0].slice(0,160),{paragraphs,modified:stamp(published_at),index:s.index,
      canonical:s.canonical||path,seoTitle:s.title,meta:s.description,image:s.image});
   pages.get('/guides').links.push(link(path,p.title));
   if(['region','category'].includes(s.topic)){
     const group=groups.get('/'+(s.topic==='region'?'regions':'categories')+'/'+encodeURIComponent(s.target));
     if(group){group.paragraphs.push(g.description);group.links.push(link(path,p.title));g.links.push(link(group.path,group.title))}
   }
 }
 return pages;
}
export function presentation(p,origin,index){
 const url=origin+p.canonical,title=(p.seoTitle||p.title)+(p.path==='/'?'':' | STAMPEE 스탬피');
 const description=p.meta||p.description,image=origin+'/assets/app/'+p.image+'.png';
 const graph=[{'@type':'BreadcrumbList',itemListElement:(p.path==='/'?['/']:['/',p.path]).map((path,i)=>({
   '@type':'ListItem',position:i+1,name:i?p.title:'STAMPEE',item:origin+path}))}];
 if(p.path==='/')graph.push({'@type':'WebSite',name:'STAMPEE',url});
 if(p.path==='/products')graph.push({'@type':'Service',name:p.title,description:p.description,url});
 if(p.path.startsWith('/guides/'))graph.push({'@type':'Article',headline:p.title,dateModified:p.modified,url,image});
 if(p.questions)graph.push({'@type':'FAQPage',mainEntity:p.questions.map(({q,a})=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))});
 return {...p,url,head:title,descriptionTag:description,card:image,robots:index&&p.index&&p.canonical===p.path?'index,follow':'noindex,nofollow',schema:{'@context':'https://schema.org','@graph':graph}};
}
export function verificationTags(p,e=process.env){
 if(p.path!=='/'||p.robots!=='index,follow')return '';
 return [['google-site-verification',e.GOOGLE_SITE_VERIFICATION],['naver-site-verification',e.NAVER_SITE_VERIFICATION]]
   .filter(([,token])=>typeof token==='string'&&/^[a-zA-Z0-9_-]{8,160}$/.test(token))
   .map(([name,token])=>'<meta name="'+name+'" content="'+token+'">').join('');
}
export function renderPublic(shell,p){
 const meta={'og:title':p.head,'og:description':p.descriptionTag,'og:image':p.card,'og:url':p.url,'og:type':'website'};
 const head=verificationTags(p)+'<title>'+escape(p.head)+'</title><link rel="canonical" href="'+escape(p.url)+'">'+
   Object.entries(meta).map(([k,v])=>'<meta property="'+k+'" content="'+escape(v)+'">').join('')+
   '<meta name="twitter:card" content="summary_large_image"><meta name="description" content="'+escape(p.descriptionTag)+'">'+
   '<script type="application/ld+json">'+json(p.schema)+'</script><script id="discovery" type="application/json">'+json(p)+'</script>';
 const nav=Object.entries(sections).map(([path,[name]])=>link(path,name));
 const main='<main class="wrap discovery"><h1 class="h1">'+escape(p.title)+'</h1><p>'+escape(p.description)+'</p>'+
   p.paragraphs.map(v=>'<p>'+escape(v)+'</p>').join('')+(p.questions||[]).map(({q,a})=>'<h2 class="h3">'+escape(q)+'</h2><p>'+escape(a)+'</p>').join('')+
   '<nav>'+[...p.links,...nav].map(l=>'<a href="'+escape(l.path)+'">'+escape(l.label)+'</a>').join('')+'</nav></main>';
 return shell.replace('noindex,nofollow',p.robots).replace(/<title>.*<\/title>\s*<meta name="description"[^>]*>/,()=>head)
   .replace(/<noscript>.*<\/noscript>/,()=>main);
}
