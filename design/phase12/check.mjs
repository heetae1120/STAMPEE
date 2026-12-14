import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {setTimeout as pause} from 'node:timers/promises';
import {chromium,until} from '../../tests/helpers/chromium.mjs';

const origin='http://127.0.0.1:'+(process.env.PORT||3012);
const output=new URL('../../docs/assets/phase12/',import.meta.url);
const sizes=[[320,720],[390,844],[430,920],[768,1024],[1024,768],[1440,900],[1920,1080]];
const pages=['home','map','book'];
const keys=['d','e','f'];
test('STAMPY field guide',async t=>{
  const {cdp,evaluate:ev,waitFor,exceptions,click,widthFits}=await chromium(t,null,{origin});
  const size=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<741});
  async function ready(){
    await ev('document.fonts.ready.then(()=>true)');
    await ev('Promise.all([...document.images].map(i=>i.decode())).then(()=>true)');
    await pause(55);
  }
  async function open(url){
    const res=await cdp('Page.navigate',{url});
    assert(!res.errorText);
    await until(()=>ev('location.href==='+JSON.stringify(url)+' && document.readyState==="complete" && !!document.querySelector(".issue")'),url);
    await ready();
  }
  async function tap(sel){
    const [x,y,hit]=await ev(`(()=>{
      const n=document.querySelector(${JSON.stringify(sel)});
      n.scrollIntoView({block:'nearest'});
      const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return [x,y,document.elementFromPoint(x,y)?.closest("button")===n.closest("button")];
    })()`);
    assert(hit,sel+' hit target');
    for(const type of ['mousePressed','mouseReleased']){
      await cdp('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
    }
  }
  async function snap(name,full=false){
    if(process.env.CAPTURE!=='1')return;
    const opts={format:'jpeg',quality:92};
    if(full)Object.assign(opts,{captureBeyondViewport:true,clip:{x:0,y:0,scale:1,
      width:await ev('innerWidth'),height:await ev('document.documentElement.scrollHeight')}});
    const {data}=await cdp('Page.captureScreenshot',opts);
    await writeFile(new URL(name+'.jpg',output),Buffer.from(data,'base64'));
  }
  const reduced=value=>cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value}]});
  const show=async (art,page)=>{
    await click('nav button:nth-child('+(page+1)+')');
    await waitFor('.'+art+'[data-page="'+page+'"]');
    await ready();
  };
  const control=(art)=>'.chooser button:nth-of-type('+(keys.indexOf(art)+1)+')';
  await reduced('reduce');
  for(const art of keys){
    await t.test(art+' • 7 viewports, layout, map, print, stickers',async()=>{
      // A hash-only navigation intentionally keeps the previous album.
      await open(origin+'/?case='+art+'#'+art+'/home');
      await waitFor('.issue.'+art);
      const problems=[];
      for(const [width,height] of sizes){
        await size(width,height);
        for(const [page,key] of pages.entries()){
          await show(art,page);
          const mark=art+'-'+key+'-'+width;
          if(!await widthFits())problems.push(mark+' overflow');
          const flags=await ev(`(()=>{
            const errors=[];
            document.querySelectorAll("button").forEach(el=>{
              const r=el.getBoundingClientRect();
              if(r.width<39||r.height<39||!(el.getAttribute('aria-label')||el.textContent.trim()))errors.push(el.className||el.innerText);
            });
            const h=document.querySelector('.intro h1');
            if(h&&h.offsetHeight>parseFloat(getComputedStyle(h).lineHeight)*2.1)errors.push("headline wrapping");
            for(const n of document.querySelectorAll('.site .caption')){
              const r=n.getBoundingClientRect(),m=n.closest(".map").getBoundingClientRect();
              if(r.x<m.x||r.right>m.right||r.bottom>m.bottom)errors.push("caption "+n.textContent);
            }
            return errors;
          })()`);
          if(flags.length)problems.push([mark,flags]);
          if(width===1440||width===390)await snap(mark,width===390&&page!==0);
        }
      }
      // Check width with art hidden, then test each cover entry with art visible.
      await size(390,844);
      await show(art,0);
      await ev('document.head.insertAdjacentHTML("beforeend",\'<style id="no-art">svg,img,.stationery{visibility:hidden}</style>\')');
      assert(await widthFits());
      await ev('document.querySelector("#no-art").remove()');
      for(const [i,selector] of ({d:['.zone0','.zone1'],e:['.photo','.slip'],f:['.stop0','.stop1']}[art]).entries()){
        await tap(selector);await waitFor('.zone'+i+'[aria-pressed=true]');
        await show(art,0);
      }
      await tap('.intro .link');await waitFor('.openMap');
      for(let i=0;i<6;i++){
        await tap('.zone'+i+' .caption');await waitFor('.zone'+i+'[aria-pressed=true]');
        assert.equal(await ev('document.querySelector(".directory ol [aria-pressed=true]").textContent.slice(2)'),
          await ev('document.querySelector(".site[aria-pressed=true]").getAttribute("aria-label")'));
      }
      await tap('.directory li:nth-child(2) button');
      await waitFor('.zone1[aria-pressed=true]');
      await tap('.story .link');await waitFor('.album');
      assert.equal(await ev('document.querySelectorAll(".decal[aria-pressed=true]").length'),1);
      await tap('.impression .link');await waitFor('.printed');
      for(const i of [2,3,1,1])await tap('.decal:nth-child('+i+')');
      await until(()=>ev('document.querySelectorAll(".decal[aria-pressed=true]").length===3'),'3 stickers');
      assert.equal(await ev('document.getAnimations().length'),0);
      await size(1440,900);await ev('window.scrollTo(0,0)');await ready();
      await snap(art+'-proof');
      const other=keys[(keys.indexOf(art)+1)%3];
      await tap(control(other));await waitFor('.'+other+' .printed');
      assert.equal(await ev('document.querySelectorAll(".decal[aria-pressed=true]").length'),3);
      await tap('.impression .link');
      await until(()=>ev('!document.querySelector(".printed")'),'rubber reset');
      assert.deepEqual(problems,[]);
    });
  }
  await t.test('single file • navigation without network',async()=>{
    await reduced('no-preference');
    await open(origin+'/STAMPY-DEF.html');
    for(const style of keys){
      await tap(control(style));await waitFor('.issue.'+style);
      for(let i=0;i<3;i++)await show(style,i);
    }
    await tap('.impression .link');await waitFor('.printed');
    await ev('Promise.all(document.getAnimations().map(a=>a.finished)).then(()=>true)');
    const outside=await ev('performance.getEntriesByType("resource").filter(r=>!r.name.startsWith("data:")).map(r=>r.name.slice(0,70))');
    assert.deepEqual(outside,[]);
    assert.deepEqual(exceptions,[]);
  });
});
