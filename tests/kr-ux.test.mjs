import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {journey} from '../scripts/journey.mjs';
import {profile} from './helpers/journey.mjs';

test('국내 7 · 네 프로필의 공개 화면과 회원 업무를 열 가지 너비에서 확인한다',async t=>{
 const lab=await journey({qa:true,owner:true});
 t.after(()=>lab.dispose());
 lab.build();await lab.start();
 const stage=process.env.STAMPY_CAPTURES;
 assert(!stage||stage==='after');
 const folder='.stampy-local/kr67/'+stage;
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
     if(stage&&[390,1440].includes(w)){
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
 await guest.fields({region:'서울',category:'cafe',channel:'blog'},'.p2-filters');
 await guest.choose('필터 적용');
 await guest.check('location.search.includes("channel=blog")','channel filter');
 await guest.choose('지도','.ui-tabs a');
 await guest.check('location.search.includes("category=cafe")&&location.search.includes("view=map")','map filters');
 await guest.sweep('방문 지도');
 await view(guest,'/explore','map');
 await brand.signup(true,'가상담당');
 await reviewer.signup(false,'가상체험');
 await admin.enroll();
 await view(brand,'/business','brand','.biz-environment');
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
 await view(reviewer,'/my/stickerbook','stickers','.rv-nav');
 await view(reviewer,'/rewards','rewards','.rv-nav');
 await view(admin,'/admin','admin','.ac-metrics');
 await view(admin,'/admin/operations','ops','.ac-main details');
 for(const p of [guest,brand,reviewer,admin]){await p.park();assert.deepEqual([...p.errors,...p.exceptions],[])}
});
