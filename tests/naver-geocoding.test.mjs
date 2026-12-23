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
