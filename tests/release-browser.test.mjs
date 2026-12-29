import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium,until} from './helpers/chromium.mjs';
import {setup,approve,pay,shop} from './helpers/commerce.mjs';
import {setTimeout as wait} from 'node:timers/promises';

test('Chromium: discovery, first page view, keyboard, route changes, consent and role pages at eight widths',async t=>{
 const ctx=await setup(t),{origin,db,cookies,at,clock,member}=ctx;
 await member('reader');
 const c=await approve(ctx),o=await pay(ctx,c);
 clock.now=new Date(at(2));
 await ctx.request('brand',shop+'orders/'+o.id+'/publish',{});
 const {cdp,evaluate,waitFor,exceptions,click,widthFits}=await chromium(t,null,{origin});
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
   window.measures={lcp:null,cls:0,blocking:0,tasks:[],shifts:[]};
   for(const type of ['largest-contentful-paint','layout-shift','longtask']){
     new PerformanceObserver(list=>list.getEntries().forEach(e=>{
       if(type==='largest-contentful-paint')measures.lcp=Math.round(e.startTime);
       if(type==='layout-shift'&&!e.hadRecentInput){
         measures.cls+=e.value;
         measures.shifts.push([Math.round(e.startTime),e.value,e.sources.map(s=>s.node?.nodeName+'.'+s.node?.className)]);
       }
       if(type==='longtask'){measures.blocking+=Math.max(0,e.duration-50);measures.tasks.push(Math.round(e.duration))}
     })).observe({type,buffered:true});
   }`});
 const size=width=>cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<768});
 const open=async(path,selector)=>{
   await cdp('Page.navigate',{url:origin+path});
   await until(()=>evaluate('document.readyState==="complete"&&location.pathname==='+JSON.stringify(path.split('?')[0])),path);
   await waitFor(selector);
 };
 await size(390);
 await open('/?utm_source=naver&utm_medium=cpc&utm_term=forbidden','#measurement');
 await waitFor('.front-banner .atlas-strip');
 await wait(3000);
 const perf=await evaluate(`({...measures,load:performance.getEntriesByType('navigation')[0].loadEventEnd,
 fonts:performance.getEntriesByType('resource').filter(x=>x.name.endsWith('.woff2')).reduce((n,x)=>n+x.transferSize,0),images:performance.getEntriesByType('resource').filter(x=>x.initiatorType==='img').reduce((n,x)=>n+x.transferSize,0),
 js:performance.getEntriesByType('resource').filter(x=>x.name.endsWith('.js')).reduce((n,x)=>n+x.transferSize,0),
 third:performance.getEntriesByType('resource').filter(x=>!x.name.startsWith(location.origin)).length})`);
 console.log('HOME',JSON.stringify(perf));
 const contrast=await evaluate(`(()=>{
   const light=value=>value.match(/[0-9]+/g).slice(0,3).map(x=>x/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((s,c,i)=>s+c*[.2126,.7152,.0722][i],0);
   const el=document.querySelector('.hero .btn-primary'),s=getComputedStyle(el);
   const a=light(s.color),b=light(s.backgroundColor);
   return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 })()`);
 console.log('CTA CONTRAST',contrast);assert(contrast>=4.5);
 const tree=await cdp('Accessibility.getFullAXTree');
 assert(tree.nodes.some(n=>n.role.value==='heading'&&n.name?.value));
 assert.equal(perf.third,0);
 assert(!perf.shifts.some(([,value,sources])=>value>0.1&&sources.includes('ASIDE.wrap discovery')),
   'Discovery links moved through the first viewport during loading');
 const scroll=await evaluate(`new Promise(resolve=>{
   const elapsed=[],y=scrollY;let prev=performance.now();
   function measure(now){
     elapsed.push(now-prev);prev=now;
     if(elapsed.length<24){scrollBy(0,42);requestAnimationFrame(measure)}
     else{scrollTo(0,y);resolve({frames:elapsed.length,maxMs:Math.round(Math.max(...elapsed))})}
   }
   requestAnimationFrame(measure)
 })`);
 console.log('SCROLL',scroll);
 const pages=async()=>+(await db.query("SELECT count(*) FROM measurement_events WHERE name='page_view'")).rows[0].count;
 assert.equal(await pages(),0);
 await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 assert(await evaluate("document.activeElement!==document.body && document.activeElement.matches(':focus-visible')"));
 await evaluate("document.querySelector('.tray-book').focus();document.querySelector('.tray-book').click()");
 await waitFor('.hero-pop');
 await until(()=>evaluate("!!document.activeElement.closest('.hero-pop')"),'dialog focus');
 await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',windowsVirtualKeyCode:27});
 await until(()=>evaluate("!document.querySelector('.hero-pop')"),'escape');
 await click('#measurement summary');await click('#measurement [name=analytics]');await click('#measurement button');
 await until(async()=>await pages()===1,'first view');
 await evaluate('document.querySelector("a[href=\\"/experiences\\"]").click()');
 await until(async()=>await pages()===2,'second view');
 await until(()=>evaluate('document.querySelector("link[rel=canonical]")?.href===location.origin+"/experiences"'),'SPA canonical');
 await wait(250);assert.equal(await pages(),2);
 assert.equal((await db.query('SELECT first_touch FROM measurement_sessions')).rows[0].first_touch.utm_source,'naver');
 await open('/faq','#measurement');
 await waitFor('article.discovery .faq-item');
 await click('#measurement summary');await click('#measurement [name=analytics]');await click('#measurement button');
 await until(async()=>await pages()===0,'revoked');
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 const widths=[320,375,390,430,768,1024,1440,1920],overflows=[],metrics=[];
 const routes={
   visitor:['/','/how-it-works','/about','/explore','/experiences','/experiences/'+c.id,'/categories/cafe','/products','/faq','/guides','/policies','/login','/signup','/signup?role=business','/signup?role=reviewer','/brands'],
   reader:['/my','/my/profile','/my/experiences','/my/reviews','/my/calendar','/my/notifications','/my/support','/my/bookmarks','/my/redemptions','/my/stats','/my/stickerbook','/my/stamps','/rewards','/account'],
   brand:['/business','/business/brands','/business/venues','/business/campaigns','/business/campaigns/new','/business/analytics','/business/notifications','/business/settings','/business/verification','/business/shop','/business/orders'],
   ops:['/admin','/admin/members','/admin/inbox','/admin/campaigns','/admin/reviewers','/admin/business','/admin/rewards','/admin/support','/admin/permissions','/admin/audit','/admin/automation','/admin/analytics','/admin/settings','/admin/policies','/admin/privacy','/admin/verification','/admin/orders','/admin/commerce','/admin/retention','/admin/content','/admin/marketing','/admin/operations','/admin/finance']
 };
 // Keep the audited IP's 300 API calls/minute limit intact, even on fast hosts.
 const traversal=Date.now();
 for(const [who,paths] of Object.entries(routes)){
   if(who==="ops")await wait(Math.max(0,traversal+61000-Date.now()));
   if(cookies[who])await cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies[who].stampy_sid,httpOnly:true});
   for(const path of paths){
     const start=performance.now();
     await open(path,path==='/'?'.front-banner .atlas-strip':path==='/admin/marketing'?'.ac-main .policy-flow h2':path==='/admin/operations'?'.ac-main .policy-flow h1':'#root h1, #root h2, .p2, .auth-box form, .ac-main');
     if(path==='/admin'||path==='/explore'){
       await waitFor(path==='/admin'?'.ac-main h1':'.atlas-open');
       console.log('READY',path,Math.round(performance.now()-start));
     }
     await wait(180);
     assert.equal(await evaluate('location.pathname+location.search'),path);
     for(const w of [...widths].reverse()){
       await size(w);
       await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
       if(!await widthFits())overflows.push(path+'@'+w);
     }
     metrics.push(await evaluate(`({path:location.pathname,
       alt:document.querySelectorAll('img:not([alt])').length,
       controls:[...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(x=>!x.labels?.length&&!x.ariaLabel&&!x.hasAttribute('aria-labelledby')).length,
       small:[...document.querySelectorAll('a:not(.sr-only):not(.biz-skip),button,summary')].filter(x=>x.offsetHeight&&getComputedStyle(x).display!=='inline'&&(x.offsetWidth<40||x.offsetHeight<40)).map(x=>[x.nodeName,x.className||x.parentElement.className,x.offsetWidth,x.offsetHeight]).slice(0,15)
     })`));
     if(path==='/my/calendar'){
       await click('.rv-calendar button:nth-of-type(15)');
       await until(()=>evaluate("location.search.includes('date=')"),'selected calendar day');
     }
     if(path==='/admin/orders'){
       await click('.ac-main details > summary');
       await waitFor('.ac-main details[open] input[name=campaign]');
     }
     if(path==='/admin/content'){
       await evaluate("[...document.querySelectorAll('summary')].find(x=>x.textContent==='새 콘텐츠').click()");
       await waitFor('[name=seoTitle]');
     }
   }
 }
 console.log('QA',JSON.stringify({screens:metrics.length,widths,overflows,metrics}));
 assert.deepEqual(overflows,[]);
 assert.equal(metrics.reduce((n,v)=>n+v.alt,0),0);
 assert.equal(metrics.reduce((n,v)=>n+v.controls,0),0);
 assert.deepEqual(metrics.flatMap(v=>v.small),[]);
 assert.deepEqual(exceptions,[]);
});
