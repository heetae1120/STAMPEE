import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium, until } from './helpers/chromium.mjs';

test('desktop and mobile business portal in Chromium',async t=>{
 const {api,cdp,click,evaluate,fill,has,open,waitFor,widthFits,errors,exceptions}=await chromium(t);
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false});
 await open('/business');
 await waitFor('.biz-signin');
 await api('/dev/session',{id:'active-business'});
 await open('/business');
 await waitFor('.biz-main h1');
 assert.equal(await evaluate('document.querySelector(".biz-main h1").textContent'),'사업자 대시보드');
 assert(await widthFits());
 assert(await evaluate('getComputedStyle(document.querySelector(".biz-sidebar")).position === "sticky"'));
 assert.equal(await has('.site-header'),false);
 await open('/business/brands');await waitFor('.biz-main form');
 await fill('input[name=name]','브라우저 가상 브랜드');
 await click('.biz-main form button[type=submit], .biz-main form button');
 await until(()=>evaluate('document.querySelector(".biz-main details summary")?.textContent.includes("브라우저 가상 브랜드")'),'brand saved through UI');
 await open('/business/venues');await waitFor('input[name=latitude]');
 for(const [key,value] of Object.entries({name:'브라우저 가상 매장',address:'가상 주소',region:'서울',latitude:'37.5',longitude:'127.0',hours:'11:00–18:00'}))
   await evaluate(`(() => {
     const el=document.querySelector('input[name=${key}]');
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});
     el.dispatchEvent(new Event('input',{bubbles:true}));return true;
   })()`);
 await click('.biz-main form button:not([type=button])');
 await until(()=>evaluate('document.querySelector(".biz-main details summary")?.textContent.includes("브라우저 가상 매장")'),'venue saved through UI');
 await open('/business/campaigns/new');await waitFor('.biz-wizard');
 assert(await evaluate('document.querySelectorAll(".biz-steps button").length === 5'));
 await fill('select[name=venue_id]',await evaluate('document.querySelector("select[name=venue_id]").options[1].value'));
 await fill('input[name=title]','브라우저 체험단');
 const next='.biz-actions button.biz-primary[type=button]';
 await click(next);
 for(const [key,value] of Object.entries({offer:'테스트 음식 2인분',benefit:'테스트 제공권',menu:'테스트 메뉴'}))
   await fill('[name='+key+']',value);
 await click(next);
 for(const [i,key] of ['recruit_start','recruit_end','announce_at','experience_start','experience_end','review_due'].entries())
   await fill('input[name='+key+']','2099-01-0'+(i+1)+'T12:00');
 await click(next);
 await fill('textarea[name=mission]','제공 사실과 사진을 포함하세요.');
 await click(next);
 await waitFor('.biz-preview');
 await click('.biz-actions button[value=review]');
 await until(()=>evaluate('document.querySelector(".biz-main")?.textContent.includes("운영자에게 검토를 요청했어요.")'),'campaign submitted from the five-step wizard');
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await open('/business');
 await waitFor('.biz-menu-toggle');
 assert(await widthFits());
 assert.equal(await evaluate('getComputedStyle(document.querySelector("#biz-menu")).display'),'none');
 await click('.biz-menu-toggle');
 assert.equal(await evaluate('document.querySelector(".biz-menu-toggle").getAttribute("aria-expanded")'),'true');
 await click('#biz-menu a[href$="/business/services"]');
 await waitFor('.biz-service-grid');
 assert(await widthFits());
 await click('.biz-service-grid form button');
 await until(()=>evaluate('document.querySelector(".biz-values")?.textContent.includes("상담 필요")'),'mobile estimator');
 await open('/brands');
 await waitFor('#business-contact');
 assert(await widthFits());
 assert.equal(await evaluate('document.querySelector(".brands-hero h1").textContent'),'체험단 모집부터리뷰 관리까지');
 await open('/experiences');
 await waitFor('.p2 h1');
 assert.equal(await evaluate('document.querySelector(".p2 h1").textContent'),'체험단 모집');
 await api('/dev/session',{id:'operator'});
 await open('/admin');
 await until(()=>evaluate('document.querySelector(".p2")?.textContent.includes("사업자 운영")'),'operator console');
 await open('/business');
 await waitFor('.biz-signin');
 assert.deepEqual(errors,[]);
 assert.deepEqual(exceptions,[]);
});

test('address search sets store coordinates and edits invalidate late results', async t=>{
 const {api,open,waitFor,evaluate,click,widthFits,cdp}=await chromium(t);
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:850,deviceScaleFactor:1,mobile:true});
 await open('/business');
 await waitFor('.biz-signin');
 await api('/dev/session',{id:'active-business'});
 await api('/business/directory/brands',{name:'테스트 매장 브랜드',category:'food'});
 await open('/business/venues');
 await waitFor('.store-location');
 await evaluate(`window.naver={maps:{Map:class {destroy(){}},LatLng:class {},Marker:class {setMap(){}},
   Event:{addListener:(m,e,fn)=>{window.mapClick=fn;return 1},removeListener:()=>{}},
   Service:{Status:{OK:200},geocode:({query},done)=>{window.query=query;window.answer=()=>done(200,{v2:{addresses:[
   {roadAddress:'서울특별시 테스트구 예시길 123',x:'127.1',y:'37.2'}]}})}}}};true`);
 const edit=addr=>evaluate(`(() => {
   const el=document.querySelector('.store-location input[name=address]');
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(addr)});
   el.dispatchEvent(new Event('input',{bubbles:true}));return true;
 })()`);
 const coords=()=>evaluate(`Array.from(document.querySelectorAll('.store-location input[type=number]'),el=>el.value)`);
 await edit('서울 테스트구 예시길 123 1층');
 await click('.store-location button');
 await until(()=>evaluate("typeof window.answer==='function'"),'geocoder requested');
 assert.equal(await evaluate('window.query'),'서울 테스트구 예시길 123');
 await evaluate('window.answer()');
 await waitFor('.store-location [role=region]');
 assert.deepEqual(await coords(),['37.2','127.1']);
 assert(await widthFits());
 await click('.store-location button');
 await edit('서울 테스트구 예시길 124');
 await evaluate('window.answer()');
 assert.deepEqual(await coords(),['','']);
 await click('.store-location button[aria-pressed]');
 await evaluate("document.querySelector('.store-location [role=region]').scrollIntoView()");
 await until(()=>evaluate("typeof window.mapClick==='function'"),'manual map picker ready');
 await evaluate('window.mapClick({coord:{lat:()=>37.54321,lng:()=>127.12345}})');
 assert.deepEqual(await coords(),['37.5432100','127.1234500']);
 await edit('서울 테스트구 예시길 125');
 assert.deepEqual(await coords(),['','']);
});
