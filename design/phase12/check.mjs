// Run after build.mjs --offline and serve.mjs. CAPTURE=1 updates only Phase 12 evidence.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium,until} from '../../tests/helpers/chromium.mjs';

const origin='http://127.0.0.1:'+(process.env.PORT||3012);
const output=new URL('../../docs/assets/phase12/',import.meta.url);
const offline=new URL('/STAMPY-12.html',origin);
test('Phase 12 • local-only brand lab', async t=>{
  const {evaluate:ev,cdp,waitFor,click,widthFits,exceptions}=await chromium(t,null,{origin});
  const size=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<701});
  const settle=async()=>{
    await ev('document.fonts.ready.then(()=>true)');
    await ev('Promise.all([...document.images].filter(i=>i.loading!=="lazy"||i.complete).map(i=>i.decode())).then(()=>true)');
    await wait(130);
  };
  async function snap(name){
    if(process.env.CAPTURE!=='1')return;
    await settle();
    const {data}=await cdp('Page.captureScreenshot',{format:'jpeg',quality:90});
    await writeFile(new URL(name+'.jpg',output), Buffer.from(data,'base64'));
  }
  async function load(url){
    await cdp('Page.navigate',{url});
    await until(()=>ev('location.href==='+JSON.stringify(url)+' && document.readyState==="complete" && !!document.querySelector("h1")'),url);
    await settle();
  }
  const onlyLocal=async()=>{
    const urls=await ev('performance.getEntriesByType("resource").map(r=>r.name).filter(u=>!u.startsWith(location.origin+"/") && !u.startsWith("data:"))');
    assert.deepEqual(urls.map(u=>u.slice(0,60)),[]);
    assert.equal(await ev('performance.getEntriesByType("resource").filter(r=>["fetch","xmlhttprequest","beacon"].includes(r.initiatorType)).length'),0);
  };
  const style=async id=>{await click('[data-select="'+id+'"]');await waitFor('.preview.'+id);await settle()};
  const mark=(selector)=>ev('document.querySelector('+JSON.stringify(selector)+').scrollIntoView({behavior:"instant"})');
  const checkViews=async id=>{
    for (const [width,height] of [[320,730],[390,844],[430,900],[768,1024],[1024,768],[1440,900],[1920,1080]]) {
      await size(width,height);
      await wait(60);
      assert(await widthFits(),id+' '+width+'px overflow');
      assert.deepEqual(await ev(`[...document.querySelectorAll('button')].filter(b=>b.offsetWidth&&(b.offsetWidth<40||b.offsetHeight<40||!(b.innerText.trim()||b.getAttribute('aria-label')))).map(b=>b.className)`),[]);
      if (width===1440||width===390) {
        await mark('#home');
        await snap(id+(width===390?'-mobile':'-desktop'));
      }
    }
  };

  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for (const id of 'abc') {
    await t.test(id+' • responsive layout, map, campaign, stamps, collection, reward', async()=>{
      await size(1440,900);
      await load(origin+'/?style='+id);
      await waitFor('.preview.'+id);
      await checkViews(id);
      assert.equal(await ev('document.querySelector("h1").getBoundingClientRect().height < parseFloat(getComputedStyle(document.querySelector("h1")).lineHeight)*2.1'),true);
      await size(1440,900);
      await click('.hero .primary');
      await waitFor('.destination');
      await snap(id+'-map');
      assert(await ev(`(async()=>{
        const urls=new Set([...document.querySelectorAll('.piece,.islands')].map(el=>getComputedStyle(el).backgroundImage.slice(5,-2)));
        if(urls.size!==3)return false;
        for(const url of urls){
          const img=new Image();
          img.src=url;
          await img.decode();
          if(!img.naturalWidth)return false;
        }
        return true;
      })()`));
      if(id==='b'){
        await click('.showcase button:last-child');
        await waitFor('.island:nth-child(3)[aria-pressed=true]');
        await click('.showcase button:first-child');
        await waitFor('.island:nth-child(2)[aria-pressed=true]');
      }
      await size(390,844);
      await mark('#map');
      await snap(id+'-map-mobile');
      for (const width of [320,390,430,768,1024,1440,1920]){
        await size(width,850);
        assert(await widthFits(),'open map '+width);
        const blocked=await ev(`[...document.querySelectorAll(".islands button")].filter(b=>{
          const r=b.getBoundingClientRect(), el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          return r.bottom<innerHeight && r.top>80 && el?.closest('button')!==b;
        }).map(b=>b.className)`);
        assert.deepEqual(blocked,[]);
      }
      await size(1440,900);
      for(let i=1;i<=6;i++){
        const ref='.island:nth-child('+i+')';
        await click(ref);
        await waitFor(ref+'[aria-pressed="true"]');
        assert.equal(await ev('document.querySelector(".place h3").textContent'),await ev('document.querySelector(".island[aria-pressed=true] .tag").textContent'));
        await click('.destination .btn');
        await waitFor('.visit');
        assert((await ev('document.querySelector("#trips-title").textContent')).includes(await ev('document.querySelector(".place h3").textContent')));
        await click('.visit .open');await waitFor('dialog[open]');
        await click('.dismiss');await until(()=>ev('!document.querySelector("dialog")'),'close dialog');
      }
      if(id==='c')assert.equal(await ev('document.querySelectorAll(".logbook .piece").length'),6);
      await click('.save');await waitFor('.save[aria-pressed=true]');
      await click('.heading .btn');await waitFor('.visit:nth-child(7)');
      await click('.treasure');
      await until(()=>ev('document.activeElement.id==="shop"'),'chest to reward shop');
      await click('.fold');await waitFor('.fold[aria-expanded=false]');
      await mark('#experiences');
      await snap(id+'-campaigns');
      await mark('#album');
      await click('.stamp button');await waitFor('.inked:nth-child(3)');
      await click('.stickers .btn');
      await until(()=>ev('document.querySelectorAll(".pages [aria-pressed=true]").length===3'),'stickers');
      await snap(id+'-journal');
      await mark('#shop');await snap(id+'-shop');
      await click('.reward');await waitFor('dialog[open]');
      await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      await until(()=>ev('!document.querySelector("dialog")'),'Escape');
      await style(id==='a'?'b':'a');
      assert.equal(await ev('document.querySelectorAll(".inked").length'),3);
      assert.equal(await ev('document.querySelectorAll(".pages [aria-pressed=true]").length'),3);
      assert.equal(await ev('document.getAnimations().length'),0);
      await size(390,844);await click('.burger');await waitFor('nav.opened');
      await click('nav button');await waitFor('.unfold');
      await style(id);
      await mark('#album');
      await snap(id+'-journal-mobile');
      await mark('.stickers');
      await snap(id+'-stickers-mobile');
      // Hit real layout coordinates to exercise mobile hit areas and stacking.
      async function tap(selector){
        const [x,y]=await ev(`(()=>{
          const node=document.querySelector(${JSON.stringify(selector)});
          node.scrollIntoView({block:'center',behavior:'instant'});
          const box=node.getBoundingClientRect();
          return [box.x+box.width/2,box.y+box.height/2]
        })()`);
        await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
        await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
      }
      await tap('.pages button:nth-child(4)');
      await waitFor('.pages button:nth-child(4)[aria-pressed=true]');
      await tap('.stamp .btn');await waitFor('.inked:nth-child(4)');
      await tap('.island:nth-child(1)');await waitFor('.island:nth-child(1)[aria-pressed=true]');
      await tap('.destination .btn');await waitFor('.visit');
      await until(()=>ev('document.querySelector("#trips-title").textContent.includes("뷰티의 섬")'),'mobile island');
      await onlyLocal();
    })
  }
  await t.test('offline • three looks, collection reset on reload, motion',async()=>{
    await cdp('Emulation.setEmulatedMedia',{features:[]});
    await load(offline.href);
    for(const id of 'bca')await style(id);
    assert.equal(await ev('document.querySelectorAll(".inked").length'),2);
    await click('.hero .primary');await waitFor('.destination');
    assert(await ev('document.getAnimations().length>0'));
    await ev('Promise.all([...document.getAnimations()].map(a=>a.finished)).then(()=>true)');
    await ev('Promise.all([...document.images].map(i=>{i.loading="eager";return i.decode()})).then(()=>true)');
    await onlyLocal();
    assert.deepEqual(await ev('performance.getEntriesByType("resource").filter(r=>!r.name.startsWith("data:")).map(r=>r.name.slice(0,50))'),[]);
    assert.deepEqual(exceptions,[]);
  });
});
