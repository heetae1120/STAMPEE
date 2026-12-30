// RENDER_GIT_BRANCH=develop npm run build:catalog && node --test tests/edition-browser.test.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {parseEnv} from 'node:util';
import {catalogServer} from '../scripts/catalog-server.mjs';
import {chromium,until} from './helpers/chromium.mjs';

const css=await readFile('.stampy-local/catalog/assets/app/app.css','utf8').catch(error=>{
  if(error.code==='ENOENT')return '';
  throw error;
});

for(const width of [1440,390,320])test('Development home · editorial discovery and catalog search at '+width,async t=>{
  if(!css.includes('.ed-header')){
    assert.notEqual(process.env.RENDER_GIT_BRANCH,'develop','Rebuild the development catalog before testing');
    return t.skip('Requires a develop catalog build');
  }
  const defaults=parseEnv(await readFile('deploy/catalog.env.example','utf8'));
  const server=await catalogServer({...defaults,APP_BASE_URL:'https://dev.stampee.co.kr',RENDER_GIT_BRANCH:'develop'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const {cdp,open,evaluate,click,waitFor,has,widthFits,exceptions}=await chromium(t,null,{origin,mount:''});
  await cdp('Emulation.setDeviceMetricsOverride',{width,height:width<600?844:1000,deviceScaleFactor:1,mobile:width<600});
  // Exercise the SDK-unavailable path and browser location consent entirely offline.
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.STAMPY_MAP_CONFIG = {};
    window.testGeo = {calls:0, mode:'denied'};
    Object.defineProperty(navigator,'permissions',{value:{query:async()=>({state:'prompt'})}});
    Object.defineProperty(navigator,'geolocation',{value:{
      getCurrentPosition(success,failure){
        window.testGeo.calls++;
        const mode=window.testGeo.mode;
        queueMicrotask(()=>{
          if(mode==='denied')return failure({code:1,PERMISSION_DENIED:1});
          const [latitude,longitude]=mode==='busan'?[35.1595,129.0604]:[37.54811,127.0456544];
          success({coords:{latitude,longitude,accuracy:50},timestamp:Date.now()});
        });
      }
    }});
  `});
  await open('/');
  await waitFor('.ed-hero .ed-slide');
  await waitFor('.front-card');
  await evaluate('document.fonts.ready.then(()=>true)');
  assert(await widthFits(),'home fits the viewport');
  assert.equal(await evaluate('document.querySelectorAll(".ed-shortcuts a").length'),8);
  await until(()=>evaluate('Array.from(document.querySelectorAll(".ed-hero img,.ed-shortcuts img,.ed-grid img")).filter(i=>i.complete&&i.naturalWidth>0).length === 14'),'all editorial images loaded');
  const slide=()=>evaluate('document.querySelector(".ed-hero .ed-slide")?.innerText');
  const first=await slide();
  assert.match(first,/성수에서\s*만난/);
  await click('.ed-next');
  await until(async()=>{const next=await slide();return next && next!==first},'advance the editorial');
  await click('.ed-prev');
  await until(async()=>await slide()===first,'return to the initial editorial');

  const mobile=width<=799;
  const checkTab=async (name,focused=false)=>{
    const tab='#ed-tab-'+name;
    await waitFor(tab+'[aria-selected=true]');
    const state=await evaluate(`Array.from(document.querySelectorAll('.ed-tabs [role=tab]'),tab=>{
      const panel=document.getElementById(tab.getAttribute('aria-controls'));
      return [tab.textContent.trim(),tab.getAttribute('aria-selected'),tab.tabIndex,panel?.getAttribute('role'),
        panel?.getAttribute('aria-labelledby')===tab.id,!!panel?.getClientRects().length];
    })`);
    assert.deepEqual(state,['오늘의 추천','내 주변'].map((title,i)=>{
      const active=(i===0)===(name==='picks');
      return [title,String(active),active?0:-1,'tabpanel',true,active];
    }));
    if(focused)assert.equal(await evaluate('document.activeElement.id'),tab.slice(1));
    assert(await widthFits(),name+' panel fits the viewport');
  };
  if(mobile){
    await waitFor('.ed-tabs[role=tablist]');
    await checkTab('picks');
    assert.equal(await has('.ed-map-canvas,.ed-map-list'),false,'do not load maps in the hidden panel');
    assert(await evaluate('document.querySelector(".ed-grid .ed-photo").getBoundingClientRect().top < innerHeight'),
      'first campaign photo starts in the initial mobile viewport');
    await evaluate('document.querySelector("#ed-tab-picks").focus()');
    for(const [key,code,name] of [['ArrowRight',39,'near'],['ArrowRight',39,'picks'],['ArrowLeft',37,'near'],['Home',36,'picks'],['End',35,'near']]){
      for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code});
      await checkTab(name,true);
    }
  }else{
    assert.equal(await has('.ed-tabs [role=tab]'),false);
    const [banner,map]=await evaluate(`['.ed-hero','.ed-local'].map(selector=>{
      const {left,right,height}=document.querySelector(selector).getBoundingClientRect();
      return {left,right,height};
    })`);
    assert(banner.height>0 && map.height>0 && banner.right<=map.left,'desktop shows the banner and map side by side');
  }
  const venues=()=>evaluate('document.querySelectorAll(".ed-map-list button[data-id]").length');
  const mapUrl=async()=>new URL(await evaluate('document.querySelector(".ed-local-all").href'));
  const selectedName=()=>evaluate('document.querySelector(".ed-local-detail strong")?.textContent');
  await waitFor('.ed-map-list');
  await until(async()=>await venues()===10,'Seongdong listings remain available without the SDK');
  assert.equal(await evaluate('window.testGeo.calls'),0,'do not prompt on arrival');
  for(const type of ['restaurant','all','cafe']){
    await click('.ed-local-filter button[data-type="'+type+'"]');
    await until(async()=>await venues()===(type==='all'?10:5),'show '+type+' listings');
    const map=await mapUrl();
    assert.equal(map.searchParams.get('district'),'성동구');
    assert.equal(map.searchParams.get('view'),'map');
    assert.equal(map.searchParams.get('type')??'all',type);
    assert(await widthFits(),'filtered map fits the viewport');
  }
  const before=await selectedName();
  const {id,label}=await evaluate(`(() => {
    const previous=document.querySelector('.ed-local-detail strong').textContent;
    const row=Array.from(document.querySelectorAll('.ed-map-list button[data-id]'))
      .find(button=>!button.getAttribute('aria-label').includes(previous));
    return {id:row.dataset.id,label:row.getAttribute('aria-label')};
  })()`);
  await click('.ed-map-list button[data-id="'+id+'"]');
  await until(async()=>await selectedName()!==before,'switch the selected venue');
  if(mobile){
    await click('#ed-tab-picks');
    await checkTab('picks');
    await click('#ed-tab-near');
    await checkTab('near');
    assert.equal((await mapUrl()).searchParams.get('type'),'cafe','retain the filter across tab changes');
    assert.equal(await selectedName(),label.replace(/ 선택$/,''));
    assert.equal(await evaluate('window.testGeo.calls'),0,'switching tabs does not prompt for location');
  }
  const name=new URL(await evaluate('document.querySelector(".ed-local-detail").href')).searchParams.get('visit');
  assert.equal(name,await selectedName());
  assert(name&&label.includes(name),'detail link matches the selected venue');
  await click('.ed-local-detail');
  await waitFor('.visit-preview h1');
  assert.equal(await evaluate('new URLSearchParams(location.search).get("visit")'),name);
  assert.equal(await has('.ed-local'),false);
  await evaluate('history.back()');
  await waitFor('.ed-local-all');
  if(mobile)await checkTab('near');
  await click('.ed-local-all');
  await waitFor('.xmap-page');
  assert.equal(await evaluate('new URLSearchParams(location.search).get("district")'),'성동구');
  await evaluate('history.back()');
  await waitFor('.ed-local');
  if(mobile)await checkTab('near');
  assert.equal(await evaluate('location.pathname'),'/');

  await click('.ed-locate');
  await until(()=>evaluate('window.testGeo.calls===1 && /권한|허용|차단/.test(document.querySelector(".ed-local").innerText)'),'explain location denial');
  await evaluate(`(() => {
    const district=document.querySelector('select.ed-district, .ed-district select');
    district.value='마포구';
    district.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  await until(async()=>(await mapUrl()).searchParams.get('district')==='마포구' && await venues()===10,'switch districts manually after denial');
  assert.equal(await evaluate('window.testGeo.calls'),1,'switching districts must not ask for location');
  await click('.ed-map-hint button[aria-label="네이버 지도 다시 시도"]');
  await until(()=>evaluate('window.testGeo?.calls===0 && !!document.querySelector(".ed-map-list")'),'recover in a fresh document');
  if(mobile)await checkTab('near');
  assert.equal((await mapUrl()).searchParams.get('district'),'마포구','retry keeps the manual district');

  for(const mode of ['busan','seongsu']){
    await cdp('Page.reload');
    await until(()=>evaluate('window.testGeo?.calls===0 && !!document.querySelector(".ed-locate")'),'fresh location session');
    if(mobile)await checkTab('near');
    await evaluate('window.testGeo.mode='+JSON.stringify(mode));
    await click('.ed-locate');
    if(mode==='busan'){
      await waitFor('.ed-local-empty');
      assert.equal(await venues(),0,'no Seoul venues presented as nearby in Busan');
      assert.equal(await has('.ed-local-detail'),false);
    }else{
      await until(async()=>(await mapUrl()).searchParams.get('region')==='near' && await selectedName()==='블루보틀 성수 카페','nearest venue becomes the selected detail');
      assert.equal((await mapUrl()).searchParams.has('district'),false);
      const urls=await evaluate('Array.from(document.querySelectorAll(".ed-local a[href]"),a=>a.href).concat(location.href)');
      for(const url of urls)assert.doesNotMatch(decodeURIComponent(url),/37\.548|127\.04[56]|[?&](lat|lng|latitude|longitude)=/i);
      await click('.ed-local-all');
      await waitFor('.xmap-page');
      await until(()=>evaluate('document.querySelector(".xmap-list li .xprev-name")?.textContent==="블루보틀 성수 카페"'),'full map starts with closest venue');
      await evaluate('history.back()');
      await waitFor('.ed-local');
      if(mobile)await checkTab('near');
    }
    assert(await widthFits(),mode+' location result fits the viewport');
  }

  const count=()=>evaluate('document.querySelectorAll(".ed-grid > li").length');
  assert.equal(await count(),5);
  for(const [kind,expected] of [['visit',2],['delivery',3],['all',5]]){
    await click('.ed-filters button[data-kind="'+kind+'"]');
    await until(async()=>await count()===expected,'show '+kind+' items');
    assert(await widthFits(),'filtered home fits the viewport');
  }
  await click('.ed-grid .ed-heart');
  await waitFor('.ed-grid .ed-heart[aria-pressed="true"]');
  await click('.ed-header .ed-saved');
  await waitFor('[role=dialog]');
  assert(await widthFits(),'saved items fit the viewport');
  for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(async()=>!await has('[role=dialog]'),'close the saved items dialog');

  const input='.ed-header .ed-search input[name=q]';
  await waitFor(input);
  await evaluate('document.querySelector('+JSON.stringify(input)+').focus()');
  await cdp('Input.insertText',{text:'성수'});
  for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''});
  await waitFor('.list-head');
  assert.equal(await evaluate('location.pathname'),'/experiences');
  assert.equal(await evaluate('new URLSearchParams(location.search).get("q")'),'성수');
  assert.equal(await has('.ed-header'),false);
  assert(await widthFits(),'existing listing still fits the viewport');
  assert.deepEqual(exceptions,[]);
});
