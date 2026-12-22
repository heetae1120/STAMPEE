import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {journey} from '../scripts/journey.mjs';
import {profile} from './helpers/journey.mjs';

async function key(p,key,code){
 for(const type of ['keyDown','keyUp'])
   await p.cdp('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code});
}

async function disclosure(p,toggle,links){
 await p.resize(320,680);
 const button='document.querySelector('+JSON.stringify(toggle)+')';
 const nav='document.querySelector('+JSON.stringify(links)+')';
 await p.check(`${button}?.offsetWidth>0&&!${nav}.offsetWidth`,'collapsed menu');
 await p.click(toggle);
 await p.check(`${button}.ariaExpanded==='true'&&${nav}.offsetWidth>0`,'expanded menu');
 await p.sweep('전체 메뉴',links+' a[aria-current=page]');
 await p.resize(390,844);
 await p.js(`${nav}.querySelector('a').focus()`);
 await key(p,'Escape',27);
 await p.check(`${button}.ariaExpanded==='false'&&document.activeElement===${button}`,'escape returns focus');
 await p.click(toggle);
 await p.click(links+' a[aria-current=page]');
 await p.check(`!${nav}.offsetWidth`,'same route closes menu');
}

// Fail only the selected browser read. The retry reaches the unmodified local API.
async function recover(p,path,read,ready){
 const {identifier}=await p.cdp('Page.addScriptToEvaluateOnNewDocument',{source:`{
   const real=window.fetch;
   window.readCount=0;window.writeCount=0;
   window.fetch=(url,init)=>{
     if(init?.method==='POST'&&String(url).startsWith('/api/v1/auth/'))window.writeCount++;
     if(url==='/api/v1/auth/${read}'&&init?.method==='GET'&&++window.readCount===1)
       return Promise.resolve(Response.json({error:{}},{status:503}));
     return real(url,init);
   };
 }`});
 try{
   await p.open(path);
   await p.has('.auth-box [role=alert] button');
   if(read==='impact'){
     await p.choose('회원 탈퇴','summary');
     assert(await p.js("!document.querySelector('[data-action=withdraw]')"));
   }
   assert.equal(await p.js('window.readCount'),1);
   await p.choose('다시 시도','.auth-box [role=alert] button');
   await p.has(ready);
   assert.deepEqual(await p.js('[window.readCount,window.writeCount]'),[2,0]);
 }finally{await p.cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier})}
}

test('국내 7 · 네 프로필의 공개 화면과 회원 업무를 열 가지 너비에서 확인한다',async t=>{
 const lab=await journey({qa:true,owner:true});
 t.after(()=>lab.dispose());
 lab.build();await lab.start();
 const stage=process.env.STAMPY_CAPTURES;
 assert(!stage||['after','baseline','recheck'].includes(stage));
 const folder=stage==='after'?'.stampy-local/kr67/after':'.stampy-local/kr7-recheck/'+stage;
 if(stage)await mkdir(folder,{recursive:true});
 const [guest,brand,reviewer,admin]=await Promise.all(['visitor','studio','paper','owner'].map(k=>profile(t,lab,k)));
 const view=async(p,path,key,selector='h1')=>{
   // Sample a stable phone viewport separately from the responsive resize sweep.
   await p.resize(390,844);
   await p.open(path);await p.has(selector);
   await p.js("document.fonts.ready.then(()=>true)");
   await p.js('new Promise(resolve=>setTimeout(()=>resolve(true),500))');
   const perf=await p.js(`({load:Math.round(performance.getEntriesByType("navigation")[0].loadEventEnd),cls:window.uxShift||0})`);
   console.log('page',key,perf);
   assert(perf.load>0&&Number.isFinite(perf.cls),key+' navigation sample');
   for(const w of [320,360,375,390,412,430,768,1024,1440,1920]){
     await p.resize(w,w<768?844:900);
     await p.js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
     const overflow=await p.js('document.documentElement.scrollWidth-innerWidth');
     assert(overflow<=1,key+' overflow '+w+' +'+overflow);
     const check=await p.js(`(()=>{
       const nodes=[...document.querySelectorAll('.atlas-paths a,.atlas-feeds button,.signup-options a,.rv-profile + .rv-actions a,.biz-route a,.ac-main .ac-seg a,.p2-filter-actions button')].filter(e=>e.getClientRects().length);
       return nodes.every(e=>{const b=e.getBoundingClientRect();return b.width>=40&&b.height>=40&&e.scrollWidth<=e.clientWidth+1});
     })()`);
     assert(check,key+' touch '+w);
     if(['admin','ops','reviewer','activity','reviews','stamps','stickers','rewards','profile'].includes(key)){
       const active=await p.js(`(()=>{
         const nav=document.querySelector('.rv-nav,.ac-side');
         const links=nav.querySelectorAll('a[aria-current=page]');
         const button=nav.querySelector('.ui-section-toggle');
         const current=links[0], element=innerWidth<=900?button:current;
         const box=nav.getBoundingClientRect(),item=element?.getBoundingClientRect();
         return links.length===1&&button.querySelector('strong').textContent===current.textContent&&
           item.height>=40&&item.left>=box.left-1&&item.right<=box.right+1&&item.top>=box.top-1&&item.bottom<=box.bottom+1;
       })()`);
       assert(active,key+' active menu '+w);
     }
     if(stage&&[390,1440].includes(w)&&!['profile','account'].includes(key)){
       await p.js('scrollTo(0,0);document.fonts.ready.then(()=>new Promise(r=>setTimeout(()=>r(true),450)))');
       assert(await p.js('!document.body.innerText.includes("@") && !location.hash && !document.querySelector("input[type=password]:not(:placeholder-shown):valid")?.value'),key);
       const {data}=await p.cdp('Page.captureScreenshot',{format:'webp',quality:82});
       await writeFile(folder+'/'+key+'-'+w+'.webp',Buffer.from(data,'base64'));
     }
   }
 };
 for(const p of [guest,brand,reviewer,admin])await p.cdp('Page.addScriptToEvaluateOnNewDocument',{source:`new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.uxShift=(window.uxShift||0)+e.value}).observe({type:'layout-shift',buffered:true})`});
 await view(guest,'/','home','#hero-title');
 const contrast=await guest.js(`(()=>{
   const l=s=>s.match(/[0-9]+/g).slice(0,3).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4)
     .reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
   const style=getComputedStyle(document.querySelector('.atlas-paths .btn-primary'));
   const a=l(style.color),b=l(style.backgroundColor);
   return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
 })()`);
 assert(contrast>=4.5);console.log('CTA contrast',contrast);
 await guest.choose('마감 임박');await guest.text('72시간 이내');
 await guest.choose('신규 등록');await guest.text('지난 7일');
 await guest.click('.tray-book');await guest.has('#atlas-info');await guest.sweep('소개 팝업');
 await view(guest,'/signup','signup','.signup-options');
 await view(guest,'/login','login','[data-action=login]');
 await recover(guest,'/login','status','[data-action=login]');
 await guest.resize(360,400);
 await guest.js("document.querySelector('[name=password]').focus()");
 await guest.check(`(()=>{
   const el=document.activeElement;
   if(el.name!=='password')return false;
   el.scrollIntoView({block:'center',behavior:'instant'});
   const b=el.getBoundingClientRect();
   return b.top>=0&&b.bottom<=innerHeight&&document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el;
 })()`,'password field with reduced viewport');
 await guest.sweep('입력과 제출','[data-action=login] button[type=submit]');
 await view(guest,'/experiences','list','.p2-filters');
 await guest.resize(375,690);
 await guest.cdp('Page.bringToFront');
 await guest.js("document.querySelector('.ui-skip').focus()");
 const skip=await guest.js(`(()=>{
   const link=document.querySelector('.ui-skip');
   return {focused:link.matches(':focus'),width:link.offsetWidth,height:link.offsetHeight,position:getComputedStyle(link).position};
 })()`);
 assert(skip.focused&&skip.width>=40&&skip.height>=40,JSON.stringify(skip));
 await key(guest,'Enter',13);
 await guest.check('document.activeElement.id==="main"','skip link');
 await guest.click('.menu-btn');
 await guest.has('.mobile-menu[open]');
 assert.deepEqual(await guest.js('[document.activeElement.className,document.documentElement.style.overflow]'),['modal-close','hidden']);
 await key(guest,'Tab',9);
 await guest.check('document.activeElement.matches(".mobile-menu a")','dialog keyboard');
 await key(guest,'Escape',27);
 await guest.check('document.activeElement.matches(".menu-btn")&&!document.documentElement.style.overflow','dialog closed');
 for(const suffix of ['', '?view=map','']){
   await guest.click('.menu-btn');
   await guest.click('.mobile-menu a[href$="/experiences'+suffix+'"]');
   await guest.check('!document.querySelector(".mobile-menu")&&location.search==='+JSON.stringify(suffix),'list/map menu');
 }
 await guest.fields({region:'서울',category:'cafe',channel:'blog'},'.p2-filters');
 await guest.choose('필터 적용');
 await guest.check('location.search.includes("channel=blog")','channel filter');
 await guest.choose('지도','.ui-tabs a');
 await guest.check('location.search.includes("category=cafe")&&location.search.includes("view=map")','map filters');
 await guest.sweep('방문 지도');
 await view(guest,'/explore','map');
 await guest.open('/signup?role=reviewer');
 const password=randomUUID();
 await guest.submit('signup',{email:'visitor@stampy.test',password,confirm:randomUUID(),privacy:true,service:true});
 await guest.check(`document.activeElement.matches('[name=confirm][aria-invalid=true]')&&
   document.getElementById(document.activeElement.getAttribute('aria-describedby'))?.role==='alert'`,'mismatch feedback');
 await guest.fields({confirm:password});
 await guest.check(`!document.querySelector('[aria-invalid=true],form [role=alert]')`,'corrected password');
 await guest.click('.auth-password button');
 await guest.has('[name=confirm][type=text]');
 await guest.click('.auth-password button');
 await guest.has('[name=confirm][type=password]');
 await guest.park();
 await brand.signup(true,'가상담당');
 await reviewer.signup(false,'가상체험');
 await admin.enroll();
 await view(brand,'/business','brand','.biz-environment');
 await disclosure(brand,'.biz-menu-toggle','#biz-menu');
 await brand.open('/business/brands');
 await brand.fields({name:'종이연구소',category:'cafe',offering:'종이 소식지'},'section.biz-panel');
 await brand.choose('등록');await brand.text('종이연구소');
 await view(brand,'/business/campaigns/new','wizard','.biz-wizard');
 const png=await readFile(lab.dir+'/sample.png','base64');
 await brand.js(`(()=>{
   const file=document.querySelector('.biz-cover input[type=file]'),dt=new DataTransfer();
   dt.items.add(new File([Uint8Array.from(atob('${png}'),c=>c.charCodeAt(0))],'sample.png',{type:'image/png'}));
   file.files=dt.files;file.dispatchEvent(new Event('change',{bubbles:true}));
 })()`);
 await brand.check('document.querySelector(".biz-cover img")?.naturalWidth>0','photo');
 await brand.choose('사진 제거');await brand.has('[name=image]');
 await view(reviewer,'/my','reviewer','.rv-profile');
 await view(reviewer,'/my/experiences','activity','.rv-nav');
 await view(reviewer,'/my/stamps','stamps','.rv-nav');
 await disclosure(reviewer,'.rv-nav button','.rv-nav .ui-section-links');
 await view(reviewer,'/my/reviews','reviews','.rv-nav');
 await view(reviewer,'/my/profile','profile','.rv-nav');
 await view(reviewer,'/my/stickerbook','stickers','.rv-nav');
 await view(reviewer,'/rewards','rewards','.rv-nav');
 await recover(reviewer,'/account','account','[data-action=logout]');
 await recover(reviewer,'/account','impact','[data-action=withdraw]');
 await view(reviewer,'/account','account','[data-action=logout]');
 await view(admin,'/admin','admin','.ac-metrics');
 await view(admin,'/admin/operations','ops','.ac-main details');
 await disclosure(admin,'.ac-side button','.ac-side .ui-section-links');
 for(const p of [brand,admin]){
   await p.resize(390,844);
   await p.open('/');
   await p.has('.header-right a[href$="/account"]');
   await p.click('.menu-btn');
   await p.has('.mobile-menu[open]');
   assert(!await p.js(`!!document.querySelector(':is(.mobile-menu,.nav,.tabbar,.site-footer) :is(a[href$="/rewards"],a[href*="/my/"])')`));
   await p.resize(1440,900);
   await p.check('!document.querySelector(".mobile-menu")&&!document.documentElement.style.overflow','desktop unlock');
 }
 for(const p of [guest,brand,reviewer,admin]){await p.park();assert.deepEqual([...p.errors,...p.exceptions],[])}
});
