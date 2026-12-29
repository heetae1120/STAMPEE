// Run after node scripts/r1-preview.mjs and npm run build:phase02.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium, until } from './helpers/chromium.mjs';
import { seedDevelopmentCampaigns } from '../server/fixtures.mjs';

const sizes = [[2048,1015],[1920,1080],[1440,900],[1366,768],[1280,720],[1024,768],
  [768,1024],[430,932],[390,844],[375,812],[320,720],[821,810],[820,810],[761,900],[760,900],[359,790],[360,790],[1101,770]];

// Measure the rendered elements, including the alignment of offer and recruitment details.
function measure() {
  const box = selector => document.querySelector(selector).getBoundingClientRect();
  const all = selector => Array.from(document.querySelectorAll(selector), el => el.getBoundingClientRect());
  const photos = all('.front-photo'), captions = all('.front-caption'), cards = all('.front-item');
  const logo = box('.front-logo svg'), first = photos[0];
  const facts = all('.front-facts'), offers = all('.front-benefit');
  const actions = all('.front-bar a, .front-bar button, .front-tabs button, .front-banner a');
  const overlap = (a,b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  return {
    logo: logo.width, header: box('.front-header').height, banner: box('.front-banner').height,
    tabs: box('.front-tabs').height, top: first.top, height: first.height,
    aligned: logo.left === first.left && first.left === box('#front-title').left,
    width: box('.front-grid').width, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    square: photos.every(p => Math.abs(p.width-p.height)<1 && Math.abs(p.width-first.width)<1),
    columns: photos.filter(p=>p.top===first.top).length,
    metadata: facts.every((r,i) => r.top >= offers[i].bottom && r.bottom <= cards[i].bottom &&
      cards.every((c,j) => c.top !== cards[i].top || facts[j].top === r.top)),
    controls: actions.every((a,i) => a.width >= 40 && a.height >= 40 && actions.slice(i+1).every(b => !overlap(a,b))),
    captions: captions.every((c,i) => c.top >= photos[i].bottom + 10 && c.bottom <= offers[i].top),
    firstRow: captions.filter((_,i) => photos[i].top === first.top).map(c => c.bottom),
  };
}

async function check(page, catalog) {
  await page.open('/');
  await page.waitFor('.front-facts');
  for (const [width,height] of sizes) {
    const mobile = width <= 760;
    await page.cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    await page.evaluate('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true))))');
    const m = await page.evaluate('('+measure.toString()+')()');
    const at = width+' × '+height+' '+JSON.stringify(m);
    assert.ok(!m.overflow && m.width <= 1320 && m.aligned && m.controls && m.square && m.captions && m.metadata, at);
    assert.ok(m.logo <= 184 && (width <= 1100 || m.logo === 184), at);
    assert.equal(m.tabs, width < 640 ? 72 : 88, at);
    const banner = mobile ? Math.max(200, Math.min(264, width * .44)) : 288;
    assert.ok(Math.abs(m.banner - banner) < 1 && m.top === m.header + m.banner + m.tabs, at);
    if (width > 820) assert.equal(m.header, 68, at);
    if (catalog) {
      assert.equal(m.columns, width >= 1100 ? 5 : width >= 860 ? 4 : width >= 640 ? 3 : 2, at);
      if (width === 1366) assert.ok(m.firstRow.every(y=>y<height), at);
    }
    await page.click('.front-bar button');
    await page.waitFor('.front-search input');
    assert.ok(await page.widthFits(), 'search at '+width);
    await page.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
    await until(()=>page.evaluate('!document.querySelector(".front-search") && document.activeElement.matches(".front-bar button")'),'return focus');
  }
  assert.deepEqual(page.exceptions, []);
}

test('compact API home with two account actions', async t => {
  const page = await chromium(t, seedDevelopmentCampaigns);
  await check(page, false);
  assert.equal(await page.evaluate('document.querySelectorAll(".front-bar > a:not(.front-logo)").length'),2);
  await page.click('.front-bar a[href$="/my"]');
  await until(()=>page.evaluate('location.pathname.endsWith("/my")'),'account route');
  assert.deepEqual(page.errors, []);
});

test('compact public preview with the preserved catalogue', async t => {
  const server = spawn('python3',['-u','-m','http.server','0','--bind','127.0.0.1','--directory','.stampy-local/r1-after/public'],
    {stdio:['ignore','pipe','ignore']});
  t.after(()=>server.kill());
  const [line] = await once(server.stdout,'data');
  const port = line.toString().match(/port (\d+)/)[1];
  const page = await chromium(t,null,{origin:'http://127.0.0.1:'+port});
  await check(page, true);
  const expected = ['polo-socks','reqm-acone','granhand-sachet','reqm-qp1000c','reqm-qp2000c','reqm-qpd330','pulio-minimax'];
  if (Date.now() >= Date.parse('2026-12-23T00:00:00+09:00') && Date.now() <= Date.parse('2026-12-29T23:59:00+09:00')) {
    expected.splice(3, 0, 'might-pizza');
  }
  assert.deepEqual(await page.evaluate('[...document.querySelectorAll(".front-card")].map(a=>a.pathname.split("/").pop())'), expected);
  await page.click('.front-bar a[href$="/login"]');
  await page.waitFor('.login-kinds');
});
