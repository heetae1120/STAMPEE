import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from './helpers/chromium.mjs';

test('NAVER Maps resolves the public visit address at building level', { skip: !process.env.NAVER_BROWSER_TEST }, async t => {
  const page = await chromium(t, null, {origin:'http://127.0.0.1:8080', observe(method, params) {
    if (method === 'Network.responseReceived' && /geocode/i.test(params.response.url))
      console.log('::notice::NAVER Geocoder HTTP ' + params.response.status);
  }});
  await page.cdp('Network.enable');
  await page.open('/experiences/');
  const {outputFiles} = await build({entryPoints:['app/map/address.ts'], bundle:true, write:false, format:'iife',globalName:'storeLookup'});
  const point = await page.evaluate(outputFiles[0].text + "\nstoreLookup.findStore('서울 은평구 증산로21길 8-5 1층')");
  console.log('::notice::NAVER Maps '+JSON.stringify(point));
  assert.ok(point.roadAddress.includes('은평구 증산로21길 8-5'));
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
