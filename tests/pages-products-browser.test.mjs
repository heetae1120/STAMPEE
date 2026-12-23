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
  for (const path of ['/', '/experiences/']) {
    await page.open(path);
    await page.waitFor('.xcard .xcard-title a');
    const links = await page.evaluate(`Array.from(document.querySelectorAll('.xcard .xcard-title a'), a => a.pathname.split('/').filter(Boolean).pop())`);
    assert.deepEqual(links.sort(), [...Object.keys(products), 'might-pizza'].sort());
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
  await page.open('/experiences/?view=map');
  await page.waitFor('.xmap-list .xprev-name');
  assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('.xmap-list .xprev-name'), el => el.textContent)"), ['마이트피자']);
  assert.ok(await page.widthFits());
  const surface = await until(() => page.evaluate(`document.querySelector('.xmap-fallback') ? 'fallback' :
    document.querySelector('.xmap-canvas')?.childElementCount && !document.querySelector('.xmap-loading') ? 'initialized' : ''`), 'map or fallback');
  if (surface === 'fallback') assert.ok(await page.has('.xmap-fallback a[href^="https://map.naver.com/"]'));
  console.log('::notice::NAVER Maps ' + width + 'px ' + surface);
  await page.click('.xmap-area');
  await page.waitFor('.xmap-sheet .xmap-search-link');
  const href = await page.evaluate("document.querySelector('.xmap-sheet .xmap-search-link').href");
  assert.equal(decodeURI(href), 'https://map.naver.com/p/search/서울 은평구 마이트피자');
  await page.click('.xmap-sheet .xprev-row a');
  await page.waitFor('.visit-venue');
  assert.equal(await page.evaluate('location.pathname'), '/STAMPY/experiences/might-pizza');
  assert.equal(await page.evaluate("document.querySelector('.visit-venue a[target=_blank]').href"), href);
  assert.ok(await page.widthFits());
  assert.deepEqual(page.exceptions, []);
});
