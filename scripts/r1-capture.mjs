// Run after r1-preview.mjs with the same options. Serve only the generated public directory.
import {chromium, until} from '../tests/helpers/chromium.mjs';
import {test} from 'node:test';
import {mkdirSync,writeFileSync,readdirSync,readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const refresh=process.argv.includes('--home');
const old=process.argv.includes('--before');
const classic=process.argv.includes('--membership');
const root='.stampy-local/r1-'+(old?'before':'after')+(classic?'-membership':'');
const port=(classic?3281:3282)+(old?2:0);
const widths=[390,1440,320,360,375,430,768,1024,1920];
const output=root+'/verification/';
if(process.argv.includes('--compare')){
  let count=0;
  for(const width of widths){
    const read=path=>JSON.parse(readFileSync(path+width+'/inventory.json'));
    const before=read(output.replace('r1-after','r1-before'));
    const after=read(output);
    assert.deepEqual(Object.keys(before),Object.keys(after));
    for(const route of Object.keys(before)){
      for(const key of Object.keys(before[route])){
        assert.deepEqual(after[route][key],before[route][key],width+' '+route+' '+key);
      }
      count++;
    }
  }
  console.log(root,count,'matching screen inventories');
  process.exit(0);
}
const origin='http://127.0.0.1:'+port;
const extra=classic?[]:['/experiences/?kind=visit','/experiences/?kind=delivery','/experiences/?visit=고수닭갈비'];
const paths=readdirSync(root+'/public/STAMPY',{recursive:true})
  .filter(n=>n.endsWith('index.html')).map(n=>'/'+n.slice(0,-10)).sort();
const routes=[...paths.filter(p=>!/^\/(my|admin)\//.test(p)),...extra,'/experiences/?view=map','/404.html',
  ...paths.filter(p=>p.startsWith('/my/')),'/admin/'];
test(root,async t=>{
 const server=spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1','--directory',root+'/public'],{stdio:['ignore','pipe','ignore']});
 t.after(()=>server.kill());
 await once(server.stdout,'data');
 const p=await chromium(t,null,{origin});
 await p.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await p.cdp('Page.addScriptToEvaluateOnNewDocument',{source:`const D=Date; window.Date=class extends D{
   constructor(...args){super(...(args.length?args:[D.parse('2026-12-25T00:00:00Z')]))}
   static now(){return D.parse('2026-12-25T00:00:00Z')}
 };`});
 const errors=[];
 if (!old) {
   const artDir=root+'/public/STAMPY/assets/app/';
   const names=readdirSync(artDir).filter(f=>f.endsWith('.webp')&&!f.startsWith('atlas-ink-'));
   assert.equal(names.length,33);
   await p.open('/');
   await p.evaluate('Promise.all('+JSON.stringify(names)+'.map(n=>{const img=new Image();img.src="/STAMPY/assets/app/"+n;return img.decode()})).then(()=>true)');
 }
 for(const width of widths){
  const full=width===390||width===1440;
  const dir=output+width;
  mkdirSync(dir,{recursive:true});
  await p.cdp('Emulation.setDeviceMetricsOverride',{width,height:width<768?844:980,deviceScaleFactor:1,mobile:width<768});
  await p.cdp('Storage.clearDataForOrigin',{origin,storageTypes:'local_storage'});
  const audit=refresh?JSON.parse(readFileSync(dir+'/inventory.json')):{};
  for(const route of refresh?(full?['/',...routes.filter(r=>r.startsWith('/my/'))]:['/']):full?routes:['/','/explore/','/experiences/','/experiences/?view=map','/login/','/rewards/']){
   if(route==='/my/'||route==='/admin/'){
    await p.open('/login/');
    await p.waitFor('.login-kinds');
    if(route==='/admin/')await p.click('.login-kinds label:last-child');
    await p.click('.login-card form button');
    await until(()=>p.evaluate("location.pathname.startsWith('/STAMPY"+route.slice(0,-1)+"')"),'demo sign-in');
   }
   await p.open(route);
   await until(()=>p.evaluate("document.querySelector('main')?.innerText.length>15"),'render '+route);
   // Wait for the demo request as well as the route module.
   await delay(280);
   if (route.startsWith('/experiences/') && !route.includes('view=map') && !route.includes('visit=') && route.split('?')[0]==='/experiences/') {
     await p.waitFor('.xcard .xcard-title');
   }
   if(route==='/'){
     // Include below-fold, content-visibility:auto sections in the full-page capture.
     await p.evaluate("document.querySelectorAll('.hero ~ section.section').forEach(s=>s.style.contentVisibility='visible')");
     await p.waitFor(old ? '.featured-sec .xcard' : '.front-card');
     await p.waitFor('.book-sec .sb-page');
     await delay(950);
     await p.waitFor('.trail-walker .mascot--idle');
   }
   if(route==='/explore/')await p.waitFor('.atlas-details');
   if(route.includes('view=map'))await p.waitFor('.xmap-result b');
   if(route==='/rewards/')await p.waitFor('.rcard');
   await until(()=>p.evaluate("!document.querySelector('main [aria-busy=true],main .page-loader')"),'ready '+route);
   await p.evaluate(`(async()=>{for (const i of document.images) i.loading='eager';
     await Promise.allSettled([...document.images].map(i=>i.decode()));await document.fonts.ready;
     await Promise.all([...new Set(Array.from(document.querySelectorAll('svg image'),im=>im.href.baseVal))].map(src=>{
       const image=new Image(); image.src=src; return image.decode();
     }))})()`);
   const info=await p.evaluate(`(()=>{
    const all=s=>Array.from(document.querySelectorAll(s));
    const clean=s=>s.replace(/\\s+/g,' ').trim();
    return {url:decodeURI(location.pathname+location.search),sections:all('main section').map(el=>el.className),
      headings:all('main h1,main h2,main h3').map(el=>clean(el.textContent)),
      controls:all('a,button,select,input').map(el=>[el.tagName,clean(el.textContent),el.getAttribute('aria-label'),el.getAttribute('href')]),
      text:clean(document.body.innerText),photos:all('img').map(i=>i.getAttribute('src')),
      art:all('svg.island,svg.sticker,.mascot,.stamp-imprint,.chest').map(i=>i.getAttribute('class'))};
   })()`);
   if(!await p.widthFits()) errors.push([width,route,'overflow']);
   audit[route]=info;
   if(full || route==='/' || route==='/explore/'){
     const shot=await p.cdp('Page.captureScreenshot',{format:'jpeg',quality:85,captureBeyondViewport:true});
     writeFileSync(dir+'/'+(route.replace(/[^a-z0-9가-힣-]+/gi,' ').trim().replaceAll(' ','-')||'home')+'.jpg',Buffer.from(shot.data,'base64'));
   }
  }
  writeFileSync(dir+'/inventory.json',JSON.stringify(audit,null,2));
  console.log(width,Object.keys(audit).length,errors.length);
 }
 console.log(errors);
 assert.deepEqual(p.exceptions,[]);
 assert.equal(errors.length,0);
});
