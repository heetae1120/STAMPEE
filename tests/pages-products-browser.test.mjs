import { pagesBase } from '../scripts/pages-path.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, until } from './helpers/chromium.mjs';

const products = {
  'reqm-qp1000c': '28,500', 'reqm-qp2000c': '36,900', 'reqm-qpd330': '19,900',
  'pulio-minimax': '50,000', 'reqm-acone': '77,900', 'granhand-sachet': '47,900', 'polo-socks': '49,900',
};

async function checkPhoto(page, container, slug, fit = 'contain') {
  const expected = 'assets/products/' + slug + '.png';
  const src = await page.evaluate(`(async () => {
    const image = document.querySelector(${JSON.stringify(container + ' img.photo')});
    image.scrollIntoView({ block: 'center' });
    await image.decode();
    if (!image.naturalWidth || !image.getBoundingClientRect().width || getComputedStyle(image).objectFit !== ${JSON.stringify(fit)}) {
      throw Error('Missing photo or incorrect product framing');
    }
    return new URL(image.currentSrc).pathname;
  })()`);
  assert.equal(src, pagesBase + expected, slug);
}

for (const width of [390, 1440]) test('Pages product cards, routes and missions at ' + width, async t => {
  const origin = process.env.PAGES_ORIGIN || 'http://127.0.0.1:3124';
  const page = await chromium(t, null, { origin, mount: pagesBase.slice(0,-1) });
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  const pizzaOpen = Date.now() >= Date.parse('2026-12-23T00:00:00+09:00') && Date.now() <= Date.parse('2026-12-29T23:59:00+09:00');
  for (const path of ['/', '/experiences/']) {
    await page.open(path);
    const selector = path === '/' ? '.front-card' : '.xcard:not(.visit-list-card) .xcard-title a';
    await page.waitFor(selector);
    const links = await page.evaluate(`Array.from(document.querySelectorAll('${selector}'), a => a.pathname.split('/').filter(Boolean).pop())`);
    const expected = Object.keys(products);
    if (path !== '/' || pizzaOpen) expected.push('might-pizza');
    assert.deepEqual(links.sort(), expected.sort());
    for (const slug of Object.keys(products)) {
      const cover = path === '/' && ['polo-socks', 'reqm-acone', 'granhand-sachet'].includes(slug);
      const photo = path === '/' ? `.front-card[href$="/${slug}"] .front-photo` : `.xcard:has(.xcard-title a[href$="/${slug}"]) .xcard-photo`;
      await checkPhoto(page, photo, slug, cover ? 'cover' : 'contain');
    }
    assert.ok(await page.widthFits(), path);
  }
  for (const [slug, price] of Object.entries(products)) {
    await page.open('/experiences/' + slug + '/');
    await page.waitFor('.detail-grid h1');
    const body = await page.evaluate('document.body.innerText');
    assert.ok(body.includes(price + '원 상당') && body.includes('리뷰 미션') && body.includes('배송형'), slug);
    await checkPhoto(page, '.detail-photo', slug);
    assert.ok(await page.widthFits(), slug);
  }
  await page.open('/experiences/?view=map' + (pizzaOpen ? '' : '&status=all'));
  await page.waitFor('.xmap-list .xprev-name');
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('.xmap-list li[data-venue]:not([data-example]) .xprev-name'), el => el.textContent)"), ['마이트피자']);
  assert.ok(await page.widthFits());
  const surface = await until(() => page.evaluate(`document.querySelector('.xmap-fallback') ? 'fallback' :
    document.querySelector('.xmap-canvas')?.childElementCount && !document.querySelector('.xmap-loading') ? 'initialized' : ''`), 'map or fallback');
  if (process.env.REQUIRE_NAVER_MAP === 'true') assert.equal(surface, 'initialized');
  if (surface === 'fallback') assert.ok(await page.has('.xmap-fallback a[href^="https://map.naver.com/"]'));
  console.log('::notice::NAVER Maps ' + width + 'px ' + surface);
  const copy = await page.evaluate("document.querySelector('.xmap-list').innerText");
  assert.ok(copy.includes('20명') && copy.includes('12.23 – 12.29'), copy);
  assert.ok(copy.includes('서울 은평구 증산로21길 8-5 1층') && !copy.includes('지역 핀') && !copy.includes('위치 추정'));
  if (surface === 'initialized') {
    await page.waitFor('.xmap-canvas .xmap-store-pin');
    const pin = await page.evaluate(`(() => {
      const b = document.querySelector('.xmap-store-pin');
      b.scrollIntoView({block:'center',behavior:'instant'});
      const r = b.getBoundingClientRect();
      return {x:r.x+r.width/2,y:r.y+r.height/2,text:b.getAttribute("aria-label")};
    })()`);
    assert.ok(pin.text.includes('마이트피자'));
    assert.ok(await page.evaluate("document.querySelector('.xmap-store-pin img').decode().then(()=>true)"));
    if (pizzaOpen) assert.ok(pin.text.includes('20명'));
    for (const type of ['mousePressed','mouseReleased']) {
      await page.cdp('Input.dispatchMouseEvent',{type, x:pin.x,y:pin.y,button:'left',clickCount:1});
    }
  } else {
    await page.click('.xmap-pick');
    await page.waitFor('.xmap-sheet .xmap-search-link');
    await page.click('.xmap-sheet .xprev-row a');
  }
  await page.waitFor('.visit-venue');
  const detail = await page.evaluate('document.body.innerText');
  assert.ok(detail.includes('20명') && detail.includes('2026.12.23 – 2026.12.29'));
  assert.ok(detail.includes('서울 은평구 증산로21길 8-5 1층') && !detail.includes('위치 추정'));
  assert.ok(await page.evaluate("document.querySelector('.detail-photo img.visit-logo').decode().then(()=>true)"));
  if (surface === 'initialized') await page.waitFor('.visit-map .xmap-store-pin');
  assert.equal(await page.evaluate('location.pathname'), pagesBase + 'experiences/might-pizza');
  const href = await page.evaluate("document.querySelector('.visit-venue a[target=_blank]').href");
  assert.equal(decodeURI(href), 'https://map.naver.com/p/search/서울 은평구 증산로21길 8-5');
  assert.ok(await page.widthFits());
  assert.deepEqual(page.exceptions, []);
});

for (const width of [390, 1440]) test('Unified Seoul visit map at ' + width, async t => {
  const origin = process.env.PAGES_ORIGIN || 'http://127.0.0.1:3124';
  const page = await chromium(t, null, { origin, mount: pagesBase.slice(0,-1) });
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  await page.open('/experiences/?view=map' + (width === 390 ? '&samples=1' : ''));
  const expectCount = n => until(async () => await page.evaluate("document.querySelectorAll('.xmap-list [data-venue]').length") === n, n + ' map results');
  const names = () => page.evaluate("Array.from(document.querySelectorAll('.xmap-list .xprev-name'), el => el.textContent)");
  await expectCount(250);
  assert.equal((await names())[0], '마이트피자');
  assert.equal(await page.has('.sample-link'), false);
  assert.ok(await page.widthFits());
  if (process.env.REQUIRE_NAVER_MAP === 'true') {
    await page.waitFor('.xmap-store-pin');
    await page.waitFor('.xmap-example-pin');
    assert.equal(await page.has('.xmap-cluster'), false);
    assert.ok(await page.evaluate("document.querySelector('.xmap-example-pin').innerText.includes('20명')"));
  }
  await page.click('.xmap-demo input');
  await expectCount(56);
  assert.ok(!(await page.evaluate("document.querySelector('.xmap-list').innerText")).includes('미확인'));
  await page.click('.xmap-demo input');
  await expectCount(250);
  await page.evaluate(`(() => {
    const el = document.querySelector('select[aria-label="자치구"]');
    el.value = '은평구';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await expectCount(10);
  assert.equal((await names()).filter(n => n.startsWith('스타벅스')).length, 1);
  const category = name => page.evaluate(`Array.from(document.querySelectorAll('.xmap-filters .chip')).find(b => b.innerText.startsWith('${name}')).click()`);
  await category('식당');
  await expectCount(5);
  assert.ok((await names()).includes('마이트피자'));
  await category('카페');
  await until(async () => !(await names()).includes('마이트피자'), 'cafes only');
  await expectCount(5);
  if (process.env.REQUIRE_NAVER_MAP === 'true') await page.waitFor('.xmap-example-pin');
  await page.click('.xmap-list [data-example] .xmap-pick');
  await page.waitFor('.xmap-sheet .xprev-example a[href^="https://map.naver.com/p/search/"]');
  assert.equal(await page.has('.xmap-sheet .xprev-camps'), false);
  const cafe = (await names())[0];
  await page.click('.xmap-sheet .visit-details-link');
  await page.waitFor('.visit-preview h1');
  assert.ok(await page.evaluate("document.querySelector('.visit-preview h1').innerText.includes(" + JSON.stringify(cafe) + ")"));
  await page.click('.visit-preview .crumbs a');
  await expectCount(5);
  assert.deepEqual((await names())[0], cafe);
  assert.ok(await page.widthFits());
  assert.deepEqual(page.exceptions, []);
  console.log('::notice::Unified Seoul map ' + width + 'px - 250 locations, district, type and review filters verified');
});

for (const width of [390, 1440]) test('Direct preview from a store pin at ' + width, async t => {
  const origin = process.env.PAGES_ORIGIN || 'http://127.0.0.1:3124';
  const page = await chromium(t, null, { origin, mount: pagesBase.slice(0,-1) });
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  const name = width === 390 ? '고수닭갈비' : '스타벅스 연신내역사거리점';
  await page.open('/experiences/?view=map&q=' + encodeURIComponent(name));
  await page.waitFor('.xprev-example .visit-details-link');
  assert.equal(await page.evaluate('document.querySelectorAll(".xprev-example").length'), 1);
  if (process.env.REQUIRE_NAVER_MAP === 'true') {
    await page.waitFor('button.xmap-example-pin.pin-full');
    const pin = await page.evaluate(`(() => {
      const el = document.querySelector('.xmap-example-pin');
      el.scrollIntoView({block:'center',behavior:'instant'});
      const b = el.getBoundingClientRect();
      return { x:b.x+b.width/2, y:b.y+b.height/2, text:el.innerText };
    })()`);
    assert.ok(pin.text.includes(name) && pin.text.includes('20명'));
    for (const type of ['mousePressed','mouseReleased']) {
      await page.cdp('Input.dispatchMouseEvent', { type, x:pin.x, y:pin.y, button:'left', clickCount:1 });
    }
  } else {
    await page.click('.visit-details-link');
  }
  await page.waitFor('.visit-preview .facts');
  assert.equal(await page.evaluate("new URL(location.href).searchParams.get('visit')"), name);
  await page.open('/experiences/?visit=' + encodeURIComponent(name));
  await page.waitFor('.visit-preview .facts');
  const body = await page.evaluate('document.body.innerText');
  for (const str of [name, '20명', '테스트용 공고', '리뷰 미션 예시', '네이버 지도에서 보기']) assert.ok(body.includes(str), str);
  assert.equal(await page.has('.visit-preview form, .visit-preview .apply-action'), false);
  if (width === 1440) await page.evaluate('document.querySelector(".apply-panel .visit-mark img").decode()');
  else assert.ok(body.includes('임시 로고'));
  assert.ok(await page.widthFits());
  assert.deepEqual(page.exceptions, []);
  console.log('::notice::Visit preview at ' + width + 'px verified including cold reload');
});

for (const width of [390, 1440]) test('All, delivery and visit listings at ' + width, async t => {
  const origin = process.env.PAGES_ORIGIN || 'http://127.0.0.1:3124';
  const page = await chromium(t, null, { origin, mount: pagesBase.slice(0,-1) });
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  const count = n => until(() => page.evaluate(`document.querySelector('.result-bar .num')?.textContent === '${n}'`), 'catalog count ' + n);
  const titles = () => page.evaluate("Array.from(document.querySelectorAll('.xcard-title'), el => el.innerText)");
  const choose = kind => page.click('[data-kind="' + kind + '"]');
  await page.open('/experiences/');
  await count(257);
  assert.equal((await titles()).length, 12);
  assert.ok(await page.has('.visit-list-card .visit-mark'));
  assert.ok(await page.widthFits());
  await choose('delivery');
  await count(7);
  assert.equal((await titles()).length, 7);
  assert.ok(await page.evaluate("Array.from(document.querySelectorAll('.xcard-meta')).every(el => el.innerText.includes('배송형'))"));
  await choose('visit');
  await count(250);
  assert.ok((await titles())[0].includes('마이트피자'));
  assert.ok(await page.widthFits());
  const seen = new Set();
  for (let i = 1; i <= 21; i++) {
    await until(() => page.evaluate(`document.querySelector('.catalog-pager select')?.value === '${i}'`), 'visit page ' + i);
    assert.ok(await page.evaluate("Array.from(document.querySelectorAll('.xcard-meta')).every(el => el.innerText.includes('방문형'))"));
    for (const title of await titles()) seen.add(title);
    if (i < 21) await page.click('.catalog-pager button:last-child');
  }
  assert.equal(seen.size, 250);
  const last = (await titles())[0];
  await page.click('.visit-list-card .xcard-title a');
  await page.waitFor('.visit-preview .facts');
  assert.equal(await page.evaluate("document.querySelector('.visit-preview h1').innerText"), last);
  await page.click('.visit-preview .crumbs a');
  await count(250);
  assert.equal((await titles())[0], last);
  await page.evaluate(`(() => {
    const district = document.querySelector('select[aria-label="방문 지역"]');
    district.value = '은평구';
    district.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await count(10);
  assert.equal((await titles()).length, 10);
  assert.ok((await titles()).some(n => n.includes('마이트피자')));
  await choose('all');
  await count(257);
  await page.open('/experiences/?kind=visit&q=' + encodeURIComponent('고수닭갈비'));
  await count(1);
  assert.deepEqual(await titles(), ['고수닭갈비 방문 체험단']);
  assert.ok(await page.widthFits());
  assert.deepEqual(page.exceptions, []);
  console.log('::notice::Catalog ' + width + 'px verified 257 total, 7 delivery, 250 unique visits and return to list');
});

for (const width of [390, 1440]) test('R1 wordmark, cover and six interactive islands at ' + width, async t => {
  const origin = process.env.PAGES_ORIGIN || 'http://127.0.0.1:3124';
  const page = await chromium(t, null, { origin, mount: pagesBase.slice(0, -1) });
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  await page.open('/');
  await page.waitFor('.atlas-cover .island image');
  await page.waitFor('.front-logo svg');
  assert.ok(await page.has('.front-logo[aria-label^="STAMPEE"]'));
  assert.equal(await page.evaluate("document.querySelector('.front-banner h1').textContent"), '오늘의 체험단');
  assert.ok(await page.has('.front-banner:has(.atlas-strip) + .front-tabs'));
  assert.equal(await page.evaluate("document.querySelector('.front-banner').offsetHeight"), width === 390 ? 200 : 288);
  const titleSize = await page.evaluate("parseFloat(getComputedStyle(document.querySelector('.front-banner h1')).fontSize)");
  assert.ok(Math.abs(titleSize - (width === 390 ? 43.875 : 72)) < .1);
  assert.equal(await page.evaluate('document.querySelectorAll(".atlas-map").length'), 1);
  await page.evaluate(`Promise.all(Array.from(document.querySelectorAll('.atlas-strip image'), el=>{
    const img = new Image(); img.src=el.href.baseVal; return img.decode();
  })).then(()=>true)`);
  if (width === 390) {
    await page.click('.atlas-next');
    await until(()=>page.evaluate('document.querySelector(".atlas-trail").scrollLeft > 10'), 'mobile island navigation');
  }
  const layout = await page.evaluate(`(()=>{
    const logo = document.querySelector('.front-logo svg').getBoundingClientRect();
    const photos = Array.from(document.querySelectorAll('.front-photo'), el => el.getBoundingClientRect());
    const facts = Array.from(document.querySelectorAll('.front-facts'), el => el.getBoundingClientRect());
    const row = photos.filter(p => p.top === photos[0].top);
    return { logo: logo.width, columns: row.length,
      square: photos.every(p => Math.abs(p.width-p.height)<1 && Math.abs(p.width-photos[0].width)<1),
      aligned: row.every((_,i) => facts[i].top === facts[0].top) };
  })()`);
  assert.ok(Math.abs(layout.logo - (width === 390 ? 140.4 : 184)) < 1);
  assert.ok(layout.square && layout.aligned);
  assert.equal(layout.columns, width === 390 ? 2 : 5);
  const first = await page.evaluate(`(() => {
    const card = document.querySelector('.front-card[href$="/polo-socks"]');
    return {text: card.innerText, channels: [...card.querySelectorAll('.front-channel')].map(el=>el.ariaLabel)};
  })()`);
  assert.deepEqual(first.channels, ['네이버 블로그','인스타그램']);
  assert.match(first.text, /49,900원 상당/);
  assert.match(first.text, /신청 0 \/ 5명/);
  assert.match(first.text, /스탬프 3개/);
  await page.click('.front-tabs button:nth-child(2)');
  await page.waitFor('.front-card[href*="visit="]');
  assert.ok(await page.evaluate("Array.from(document.querySelectorAll('.front-card')).every(s=>s.innerText.includes('방문형'))"));
  assert.ok(await page.evaluate(`[...document.querySelectorAll('.front-card[href*="visit="]')].every(a=>
    a.innerText.includes('매장 예시') && !a.innerText.includes('신청') && !a.querySelector('.front-channel'))`));
  await page.click('.front-tabs button:last-child');
  await until(()=>page.evaluate("document.querySelectorAll('.front-card').length===7"),'seven deliveries');
  await page.click('.front-tabs button:first-child');
  await page.click('.front-bar button');
  await page.waitFor('.front-search input');
  await page.evaluate("document.querySelector('.front-search input').value='풀리오';document.querySelector('.front-search').requestSubmit()");
  await page.waitFor('.xcard-title a[href$="/pulio-minimax"]');
  await page.open('/');
  await page.waitFor('.front-intro .atlas-link');
  console.log('::notice::STAMPEE home ' + width + 'px masthead, card layout, filters and search verified');
  assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.atlas-cover')).backgroundColor"), 'rgb(255, 132, 186)');
  assert.equal(await page.evaluate("document.querySelectorAll('.atlas-cover .island').length"), 6);
  assert.ok(await page.widthFits());
  await page.click('.front-intro .atlas-link');
  await page.waitFor('.atlas-open .island image');
  const count = await page.evaluate(`(async () => {
    const sources = Array.from(document.querySelectorAll('.atlas-open .island image'), el => el.href.baseVal);
    await Promise.all(sources.map(src => { const img = new Image(); img.src = src; return img.decode(); }));
    return new Set(sources).size;
  })()`);
  assert.equal(count, 6);
  await page.click('.atlas-open .atlas-food');
  await page.waitFor('.atlas-food[aria-pressed=true]');
  assert.ok(await page.widthFits());
  assert.deepEqual(page.exceptions, []);
});

for (const width of [390,1440]) test('Calendar, year boundary and recommendations at '+width,async t=>{
  const page=await chromium(t,null,{origin:process.env.PAGES_ORIGIN||'http://127.0.0.1:3124',mount:pagesBase.slice(0,-1)});
  const {cdp,open,click,waitFor,evaluate,widthFits}=page;
  await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
  await open('/experiences/might-pizza/');
  await waitFor('.cal-nav');
  const month=()=>evaluate('document.querySelector(".cal-nav strong").textContent');
  assert.equal(await month(),'2026.12');
  await waitFor('.cal-close[datetime="2026-12-29"]');
  assert.equal(await evaluate('document.querySelectorAll(".cal-marks .cal-apply").length'),7);
  await click('[aria-label="다음 달"]');
  await waitFor('.cal-marks .cal-due');
  assert.equal(await month(),'2027.01');
  await click('[aria-label="이전 달"]');
  await until(async()=>await month()==='2026.12','previous year');
  await click('.cal-key button:last-child');
  await waitFor('.cal-marks .cal-due');
  await click('.cal-toggle');
  await waitFor('.cal-toggle[aria-expanded=false]');
  assert.equal(await evaluate('document.querySelector(".cal-nav").offsetHeight'),0);
  await click('.cal-toggle');
  await waitFor('.cal-toggle[aria-expanded=true]');
  assert(await widthFits());
  await click('.rel-campaigns a');
  await waitFor('.visit-preview');
  assert.match(await evaluate('document.querySelector(".visit-preview").innerText'),/미정/);
  assert(await widthFits());
  await open('/experiences/reqm-acone/');
  await waitFor('.rel-posts button');
  await click('.rel-posts button');
  await waitFor('.modal');
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
  const paths=await evaluate('[...document.querySelectorAll(".rel-campaigns a")].map(a=>a.pathname)');
  assert.equal(new Set(paths).size,6);
  assert(paths.every(x=>!x.includes('reqm-acone')));
  await click('.rel-campaigns a');
  await until(async()=>await evaluate('location.pathname')===paths[0],'related detail');
  await waitFor('.campaign-calendar');
  assert(await widthFits());
  assert.deepEqual(page.exceptions,[]);
});

test('Pages renders only public reviews for the product in newest-first order',async t=>{
  const origin=process.env.PAGES_ORIGIN||'http://127.0.0.1:3124';
  const {open,waitFor,evaluate,exceptions}=await chromium(t,null,{origin,mount:pagesBase.slice(0,-1)});
  await open('/login/');
  await waitFor('.login-kinds');
  // Seed only this disposable browser profile, never follow the external links.
  await evaluate(`localStorage.setItem('stampy.demo.v1',JSON.stringify({
    v:1,seq:1,sessionUserId:null,users:[],campaignEdits:{},stock:{},applications:[],
    ledger:[],redemptions:[],inquiries:[],adminActions:[],userStickers:[],
    reviews:[1,2,3,4,5].map(n=>({
      id:'review-'+n,channel:'blog',submittedAt:'2026-09-0'+n+'T01:00:00Z',url:'https://blog.naver.com/fixture/'+n+'?tracking=test',
      showLink:n!==3,status:n===4?'submitted':'approved',memo:'private note',
      campaignId:n===5?'product-reqm-qp1000c':'product-reqm-acone'
    }))
  }))`);
  await open('/experiences/reqm-acone/');
  await waitFor('.rel-posts a');
  assert.deepEqual(await evaluate('[...document.querySelectorAll(".rel-posts a")].map(a=>a.href)'),
    ['https://blog.naver.com/fixture/2','https://blog.naver.com/fixture/1']);
  assert.doesNotMatch(await evaluate('document.querySelector(".related").textContent'),/private note/);
  assert.deepEqual(exceptions,[]);
});
