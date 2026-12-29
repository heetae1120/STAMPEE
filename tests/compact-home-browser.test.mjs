// Run after node scripts/r1-preview.mjs and npm run build:phase02.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium, until } from './helpers/chromium.mjs';
import { seedDevelopmentCampaigns } from '../server/fixtures.mjs';

const sizes = [[2048,1015],[1920,1080],[1440,900],[1366,768],[1280,720],[1024,768],
  [768,1024],[430,932],[390,844],[375,812],[320,720],[821,810],[820,810],[761,900],[760,900],[359,790],[360,790],[1101,770]];

// Measure the rendered elements, including the rotated bounds of the stamp.
function measure() {
  const box = selector => document.querySelector(selector).getBoundingClientRect();
  const all = selector => Array.from(document.querySelectorAll(selector), el => el.getBoundingClientRect());
  const photos = all('.front-photo'), captions = all('.front-caption'), cards = all('.front-item');
  const logo = box('.front-logo svg'), tag = box('.front-tag'), first = photos[0];
  const actions = all('.front-bar a, .front-bar button, .front-tabs button, .front-banner a');
  const overlap = (a,b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  return {
    logo: logo.width, header: box('.front-header').height, banner: box('.front-banner').height,
    tabs: box('.front-tabs').height, top: first.top, height: first.height,
    aligned: logo.left === first.left && first.left === box('#front-title').left,
    width: box('.front-grid').width, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    tag: getComputedStyle(document.querySelector('.front-tag')).width,
    inside: first.left <= tag.left && tag.right <= first.right && first.top <= tag.top && tag.bottom <= first.bottom,
    controls: actions.every((a,i) => a.width >= 40 && a.height >= 40 && actions.slice(i+1).every(b => !overlap(a,b))),
    captions: captions.every((c,i) => c.top === photos[i].bottom + 12 && c.bottom <= cards[i].bottom),
    rows: cards.map(c => [c.top,c.width]), ends: captions.map(c => c.bottom), next: photos[3]?.top,
  };
}

async function check(page, catalog) {
  await page.open('/');
  await page.waitFor('.front-tag');
  for (const [width,height] of sizes) {
    const mobile = width <= 760;
    await page.cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    await page.evaluate('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true))))');
    const m = await page.evaluate('('+measure.toString()+')()');
    const at = width+' × '+height+' '+JSON.stringify(m);
    assert.ok(!m.overflow && m.width <= 1320 && m.aligned && m.controls && m.inside && m.captions, at);
    assert.ok(m.logo <= 184 && (width <= 1100 || m.logo === 184), at);
    assert.equal(m.tabs, mobile ? 44 : 52, at);
    assert.equal(m.tag, mobile ? '44px' : '56px', at);
    if (width > 820) assert.deepEqual([m.header,m.banner,m.top], [68,144,280], at);
    if (!mobile) assert.ok(Math.abs(m.height-Math.max(180,Math.min(width*.17,232))) < 1, at);
    if (catalog) {
      const [a,b,c] = m.rows;
      assert.ok((a[0] !== b[0]) === mobile && b[0] === c[0] && Math.abs(a[1]-2*b[1]) < 1 && Math.abs(b[1]-c[1]) < 1, at);
      if (width === 1366) assert.ok(m.ends.slice(0,3).every(y=>y<height) && m.next < height, at);
      if (width === 2048) assert.ok(m.ends.slice(0,6).every(y=>y<height), at);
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
  assert.deepEqual(await page.evaluate('[...document.querySelectorAll(".front-card")].map(a=>a.pathname.split("/").pop())'),
    ['polo-socks','reqm-acone','granhand-sachet','might-pizza','reqm-qp1000c','reqm-qp2000c','reqm-qpd330','pulio-minimax']);
  await page.click('.front-bar a[href$="/login"]');
  await page.waitFor('.login-kinds');
});
