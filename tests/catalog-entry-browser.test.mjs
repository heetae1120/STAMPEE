import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,until} from './helpers/chromium.mjs';

const origin=process.env.PAGES_ORIGIN||'http://127.0.0.1:3491';
test('Catalog and account guide work on a phone and desktop without submitting data',async t=>{
  const page=await chromium(t,null,{origin,mount:''});
  const go=path=>page.cdp('Page.navigate',{url:origin+path});
  for(const width of [390,1440]){
    await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
    await go('/');
    await page.waitFor('.front-card');
    assert(await page.widthFits());
    await page.waitFor('footer a[href="/members/"]');
    await go('/login/');
    await page.waitFor('.login-card a[href="/members/"]');
    await page.click('.login-card a[href="/members/"]');
    await until(()=>page.evaluate('!!document.querySelector(".standby-entry") && document.readyState==="complete"'),'account guide');
    await page.evaluate('document.fonts.ready.then(()=>true)');
    assert(await page.widthFits());
    assert.deepEqual(await page.evaluate('Array.from(document.querySelectorAll(".standby-entry a"),a=>a.pathname)'),['/business/campaigns/new','/admin/premier']);
    assert(await page.evaluate('document.querySelector(".standby-cover").getBoundingClientRect().width>=innerWidth*.95'));
  }
  assert.deepEqual(page.exceptions,[]);
});
