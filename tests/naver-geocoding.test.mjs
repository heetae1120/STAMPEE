import { pizzaVenue } from '../app/data/pages-visit.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { pagesMapConfig, publicMapId } from '../scripts/pages-map-config.mjs';
import { chromium } from './helpers/chromium.mjs';

test('NAVER Maps resolves the public visit address at building level', { skip: !process.env.NAVER_BROWSER_TEST }, async t => {
  const candidate = publicMapId(process.env.NAVER_MAP_CLIENT_ID);
  const origin = candidate ? 'https://heetae1120.github.io' : 'http://127.0.0.1:8080';
  const page = await chromium(t, null, {origin, observe(method, params) {
    if (method === 'Network.responseReceived' && /geocode/i.test(params.response.url))
      console.log('::notice::NAVER Geocoder HTTP ' + params.response.status);
  }});
  await page.cdp('Network.enable');
  if (candidate) {
    // Preview the proposed config in one isolated browser on the registered origin.
    // No production file or other browser is changed by the test.
    await page.cdp('Page.addScriptToEvaluateOnNewDocument', {
      source: 'if (location.origin === '+JSON.stringify(origin)+') { '+pagesMapConfig(candidate)+' }',
    });
    await page.open('/experiences/?view=map&status=all');
    await page.waitFor('.xmap-canvas .xmap-store-pin');
    assert.ok(await page.evaluate('window.STAMPY_MAP_CONFIG?.naverKeyId === '+JSON.stringify(candidate)));
    assert.ok(await page.evaluate('!document.querySelector(".xmap-fallback")'));
  } else {
    await page.open('/experiences/');
  }
  const {outputFiles} = await build({entryPoints:['app/map/address.ts'], bundle:true, write:false, format:'iife',globalName:'storeLookup'});
  const point = await page.evaluate(outputFiles[0].text + "\nstoreLookup.findStore('서울 은평구 증산로21길 8-5 1층')");
  assert.match(point.roadAddress, /은평구 증산로21길 8-5(?:\s|$)/);
  assert.ok(Math.hypot((point.latitude-pizzaVenue.latitude)*111000,(point.longitude-pizzaVenue.longitude)*88000) < 1, 'Review the published address point before deploying');
  if (candidate) assert.ok(await page.has('.xmap-canvas .xmap-store-pin'));
  console.log('::notice::NAVER Maps address verified at '+point.latitude+', '+point.longitude);
});

test('store addresses retain building suffixes and match only valid locations', async () => {
  const {outputFiles} = await build({entryPoints:['app/map/address.ts'], bundle:true, write:false, format:'esm'});
  const {buildingAddress,matchingPoints} = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
  const query = '서울 은평구 증산로21길 8-5';
  assert.equal(buildingAddress(query+' 1층'),query);
  assert.equal(buildingAddress(query+', 1층 101호'),query);
  const row = {roadAddress:'서울특별시 은평구 증산로21길 8-5 (신사동)',x:'126.91',y:'37.59'};
  assert.deepEqual(matchingPoints(query,[row]),[{latitude:37.59,longitude:126.91,roadAddress:row.roadAddress}]);
  assert.deepEqual(matchingPoints(query,[{...row,x:'0'},{...row,y:'127'},{...row,roadAddress:query+'1'}]),[]);
  assert.deepEqual(matchingPoints('산로21길 8-5',[row]),[]);
});
