import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {parseEnv} from 'node:util';
import {catalogServer} from '../scripts/catalog-server.mjs';
import {chromium,until} from './helpers/chromium.mjs';

test('Catalog · profile menu and My show the same saved media, scoped to the active explorer',async t=>{
  const defaults=parseEnv(await readFile('deploy/catalog.env.example','utf8'));
  const server=await catalogServer({...defaults,RENDER_GIT_BRANCH:'main'});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const {cdp,open,evaluate,click,waitFor,widthFits,exceptions}=await chromium(t,null,{origin,mount:''});
  const accounts={blog:'stampee_qa',instagram:'@stampee.qa',youtube:'@stampeetv'};
  const resize=width=>cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<600});
  async function type(selector,text){
    await waitFor(selector);
    await evaluate('document.querySelector('+JSON.stringify(selector)+').focus();document.activeElement.select()');
    await cdp('Input.insertText',{text});
  }
  async function explorer(name){
    await open('/login');
    await waitFor('.login-kinds input');
    await click('.login-kinds input');
    await type('.login-card input.input',name);
    await click('.login-card form button.btn-primary');
    await waitFor('.my-media-summary');
    assert.equal(await evaluate('location.pathname'),'/my');
  }
  async function show(){
    await waitFor('.profile-toggle');
    await evaluate('document.querySelector(".profile-toggle").focus()');
    await click('.profile-toggle');
    await waitFor('.profile-toggle[aria-expanded=true]');
    await waitFor('.profile-popover');
    assert(await evaluate(`(() => {
      const panel=document.querySelector('.profile-popover');
      const r=panel.getBoundingClientRect();
      return r.width>0 && r.height>0 && r.left>=-1 && r.right<=innerWidth+1 && panel.scrollWidth<=panel.clientWidth+1;
    })()`),'menu fits the screen');
  }
  async function escape(){
    for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await waitFor('.profile-toggle[aria-expanded=false]');
    assert(await evaluate('document.activeElement===document.querySelector(".profile-toggle")'));
  }
  async function checkSummary(connected){
    await waitFor('.my-media-summary');
    for(const [channel,account] of Object.entries(accounts)){
      const selector='.my-media-summary [data-channel="'+channel+'"]';
      await waitFor(selector);
      const value=await evaluate('document.querySelector('+JSON.stringify(selector)+').innerText');
      assert.equal(value.includes(account),connected.includes(channel),channel+' in My');
    }
  }
  async function checkMenu(connected){
    await show();
    const text=await evaluate('document.querySelector(".profile-popover").innerText');
    for(const [channel,account] of Object.entries(accounts))
      assert.equal(text.includes(account),connected.includes(channel),channel+' in the header');
    await escape();
  }

  await resize(1440);
  await explorer('스탬피탐험');
  await checkSummary([]);
  await checkMenu([]);
  await show();
  for(const type of ['mousePressed','mouseReleased'])
    await cdp('Input.dispatchMouseEvent',{type,x:2,y:180,button:'left',clickCount:1});
  await waitFor('.profile-toggle[aria-expanded=false]');
  await show();
  await click('.profile-popover a[href*="section=media"]');
  await waitFor('#profile-media');
  assert.equal(await evaluate('location.pathname+location.search+location.hash'),'/my/profile?section=media#profile-media');
  for(const [name,handle] of Object.entries(accounts))await type('#profile-media input[name="'+name+'"]',handle);
  await click('.profile-form button[type=submit]');
  await until(()=>evaluate('document.querySelector(".toast")?.innerText.includes("저장")'),'profile saved');
  const all=Object.keys(accounts);
  await checkMenu(all);

  // Full document loads read the browser's saved data without reusing component state.
  for(const path of ['/my','/']){
    await open(path);
    await waitFor(path==='/my'?'.my-media-summary':'.front-card');
    await evaluate('document.fonts.ready.then(()=>true)');
    for(const width of [320,390,768,1101,1440]){
      await resize(width);
      assert(await widthFits(),path+' at '+width);
      if(path==='/my')await checkSummary(all);
      await checkMenu(all);
    }
  }
  await open('/my/profile');
  const unlink='#profile-media [aria-label="인스타그램 연결 해제"]';
  await waitFor(unlink);
  await click(unlink);
  await checkMenu(all); // Draft edits cannot change the saved header.
  await click('.profile-form button[type=submit]');
  await until(()=>evaluate('document.querySelector(".toast")?.innerText.includes("저장")'),'channel removed');
  await checkMenu(['blog','youtube']);
  await open('/my');
  await checkSummary(['blog','youtube']);
  await explorer('다른탐험가');
  await checkSummary([]);
  await checkMenu([]);
  assert.deepEqual(exceptions,[]);
});
