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
  // Exercise both map routes offline without requesting a third-party SDK.
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'window.STAMPY_MAP_CONFIG = {}'});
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

  const pins=()=>evaluate('document.querySelectorAll(".ed-local .ed-place[data-id]").length');
  assert.equal(await pins(),8);
  const targets=await evaluate(`Array.from(document.querySelectorAll('.ed-place'),pin=>{
    const rect=pin.getBoundingClientRect();
    return {x:rect.left+rect.width/2,y:rect.top+rect.height/2,id:pin.dataset.id,name:pin.title};
  })`);
  for(const {x,y,id,name} of targets){
    for(const type of ['mousePressed','mouseReleased'])
      await cdp('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
    await waitFor('.ed-place[data-id="'+id+'"][aria-pressed="true"]');
    assert.equal(await evaluate('document.querySelector(".ed-local-detail strong").textContent'),name);
  }
  for(const type of ['restaurant','all','cafe']){
    await click('.ed-local-filter button[data-type="'+type+'"]');
    await until(async()=>await pins()===(type==='all'?8:4),'show '+type+' map pins');
    const map=new URL(await evaluate('document.querySelector(".ed-local-all").href'));
    assert.equal(map.searchParams.get('district'),'성동구');
    assert.equal(map.searchParams.get('view'),'map');
    assert.equal(map.searchParams.get('type')??'all',type);
    assert(await widthFits(),'filtered map fits the viewport');
  }
  const {id,label}=await evaluate(`(() => {
    const pin=document.querySelector('.ed-place[aria-pressed="false"]');
    return {id:pin.dataset.id,label:pin.getAttribute('aria-label')};
  })()`);
  await click('.ed-place[aria-pressed="false"]');
  await waitFor('.ed-place[data-id="'+id+'"][aria-pressed="true"]');
  const name=new URL(await evaluate('document.querySelector(".ed-local-detail").href')).searchParams.get('visit');
  assert(name&&label.includes(name),'detail link matches the selected map pin');
  await click('.ed-local-detail');
  await waitFor('.visit-preview h1');
  assert.equal(await evaluate('new URLSearchParams(location.search).get("visit")'),name);
  assert.equal(await has('.ed-local'),false);
  await evaluate('history.back()');
  await waitFor('.ed-local-all');
  await click('.ed-local-all');
  await waitFor('.xmap-page');
  assert.equal(await evaluate('new URLSearchParams(location.search).get("district")'),'성동구');
  await evaluate('history.back()');
  await waitFor('.ed-local');
  assert.equal(await evaluate('location.pathname'),'/');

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
