import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, until } from './helpers/chromium.mjs';

const products = {
  'reqm-qp1000c': '28,500', 'reqm-qp2000c': '36,900', 'reqm-qpd330': '19,900',
  'pulio-minimax': '50,000', 'reqm-acone': '77,900', 'granhand-sachet': '47,900', 'polo-socks': '49,900',
};

async function checkPhoto(page, container, slug) {
  const expected = 'assets/products/' + slug + '.png';
  const src = await page.evaluate(`(async () => {
    const image = document.querySelector(${JSON.stringify(container + ' img.photo')});
    image.scrollIntoView({ block: 'center' });
    await image.decode();
    if (!image.naturalWidth || !image.getBoundingClientRect().width || getComputedStyle(image).objectFit !== 'contain') {
      throw Error('Missing or cropped product photo');
    }
    return new URL(image.currentSrc).pathname;
  })()`);
  assert.equal(src, '/STAMPY/' + expected, slug);
}

for (const width of [390, 1440]) test('Pages product cards, routes and missions at ' + width, async t => {
  const origin = process.env.PAGES_ORIGIN || 'http://127.0.0.1:3124';
  const page = await chromium(t, null, { origin });
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  const pizzaOpen = Date.now() >= Date.parse('2026-12-23T00:00:00+09:00') && Date.now() <= Date.parse('2026-12-29T23:59:00+09:00');
  for (const path of ['/', '/experiences/']) {
    await page.open(path);
    await page.waitFor('.xcard .xcard-title a');
    const links = await page.evaluate(`Array.from(document.querySelectorAll('.xcard .xcard-title a'), a => a.pathname.split('/').filter(Boolean).pop())`);
    const expected = Object.keys(products);
    if (path !== '/' || pizzaOpen) expected.push('might-pizza');
    assert.deepEqual(links.sort(), expected.sort());
    for (const slug of Object.keys(products)) {
      await checkPhoto(page, `.xcard:has(.xcard-title a[href$="/${slug}"]) .xcard-photo`, slug);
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
      return {x:r.x+r.width/2,y:r.y+r.height/2,text:b.innerText};
    })()`);
    assert.ok(pin.text.includes('마이트피자'));
    assert.ok(await page.evaluate("document.querySelector('.xmap-store-pin img').decode().then(()=>true)"));
    if (pizzaOpen) assert.ok(pin.text.includes('20명'));
    for (const type of ['mousePressed','mouseReleased']) {
      await page.cdp('Input.dispatchMouseEvent',{type, x:pin.x,y:pin.y,button:'left',clickCount:1});
    }
  } else {
    await page.click('.xmap-pick');
  }
  await page.waitFor('.xmap-sheet .xmap-search-link');
  const href = await page.evaluate("document.querySelector('.xmap-sheet .xmap-search-link').href");
  assert.equal(decodeURI(href), 'https://map.naver.com/p/search/서울 은평구 증산로21길 8-5');
  await page.click('.xmap-sheet .xprev-row a');
  await page.waitFor('.visit-venue');
  const detail = await page.evaluate('document.body.innerText');
  assert.ok(detail.includes('20명') && detail.includes('2026.12.23 – 2026.12.29'));
  assert.ok(detail.includes('서울 은평구 증산로21길 8-5 1층') && !detail.includes('위치 추정'));
  assert.ok(await page.evaluate("document.querySelector('.detail-photo img.visit-logo').decode().then(()=>true)"));
  if (surface === 'initialized') await page.waitFor('.visit-map .xmap-store-pin');
  assert.equal(await page.evaluate('location.pathname'), '/STAMPY/experiences/might-pizza');
  assert.equal(await page.evaluate("document.querySelector('.visit-venue a[target=_blank]').href"), href);
  assert.ok(await page.widthFits());
  assert.deepEqual(page.exceptions, []);
});

for (const width of [390, 1440]) test('Unified Seoul visit map at ' + width, async t => {
  const origin = process.env.PAGES_ORIGIN || 'http://127.0.0.1:3124';
  const page = await chromium(t, null, { origin });
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
  await page.open('/experiences/?view=map' + (width === 390 ? '&samples=1' : ''));
  const expectCount = n => until(async () => await page.evaluate("document.querySelectorAll('.xmap-list [data-venue]').length") === n, n + ' map results');
  const names = () => page.evaluate("Array.from(document.querySelectorAll('.xmap-list .xprev-name'), el => el.textContent)");
  await expectCount(250);
  assert.equal((await names())[0], '마이트피자');
  assert.equal(await page.has('.sample-link'), false);
  assert.ok(await page.widthFits());
  if (process.env.REQUIRE_NAVER_MAP === 'true') {
    await page.waitFor('.xmap-cluster');
    await page.waitFor('.xmap-store-pin');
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
  if (process.env.REQUIRE_NAVER_MAP === 'true') await page.waitFor('.xmap-pin');
  await page.click('.xmap-list [data-example] .xmap-pick');
  await page.waitFor('.xmap-sheet .xprev-example a[href^="https://map.naver.com/p/search/"]');
  assert.equal(await page.has('.xmap-sheet .xprev-camps'), false);
  assert.ok(await page.widthFits());
  assert.deepEqual(page.exceptions, []);
  console.log('::notice::Unified Seoul map ' + width + 'px - 250 locations, district, type and review filters verified');
});
