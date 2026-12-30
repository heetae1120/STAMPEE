import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEnv} from 'node:util';
import {readFile} from 'node:fs/promises';
import {standby} from '../server/standby.mjs';
import {healthy} from '../scripts/health.mjs';
import {chromium,until} from './helpers/chromium.mjs';

const env={...parseEnv(await readFile('deploy/standby.env.example','utf8')),SUPPORT_EMAIL:'public@example.test'};

async function ready(t){
 const server=await standby(env);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 return 'http://127.0.0.1:'+server.address().port;
}
test('KR12 · 안내 서버는 DB·발송 키와 가입·결제 설정을 받지 않는다',async()=>{
 for(const change of [{STAMPEE_STANDBY:'false'},{SUPPORT_EMAIL:''},{PUBLIC_SIGNUP_ENABLED:'true'},
   {PAYMENT_ENABLED:'true'},{AUTH_SEND_ENABLED:'true'},{DATABASE_URL:'invalid'},{SUPABASE_URL:'invalid'},
   {RESEND_API_KEY:'invalid'},{KAKAO_CLIENT_ID:'invalid'}])
   await assert.rejects(standby({...env,...change}));
});
test('KR12 · 안내 화면, 헬스체크, 읽기 전용 경계',async t=>{
 const origin=await ready(t),probe={...env,PORT:new URL(origin).port};
 assert(await healthy(probe));
 assert(!await healthy({...probe,STAMPEE_STANDBY:'false',APP_ENV:'production'}));
 const res=await fetch(origin+'/?next=/account');
 const page=await res.text();
 assert.match(page,/키츠노드/);assert.match(page,/mailto:public@example.test/);
 for(const marker of ['카카오 브랜드 로그인','관리자 프리미어 심사','DIAMOND','미디어 연결','네이버 블로그','인스타그램','유튜브'])
   assert(page.includes(marker),marker);
 assert.doesNotMatch(page,/<script|<form|<input/);
 assert.equal(res.headers.get('set-cookie'),null);
 assert.equal((await fetch(origin+'/api/v1/auth/signup',{method:'POST'})).status,405);
 for(const path of ['/admin','/signup','/login','/api/v1/campaigns','/page.mjs','/.env'])
   assert.equal((await fetch(origin+path)).status,404);
});
test('KR12 · 기존 회원은 두 고정 주소로만 이동하고 파라미터와 쿠키를 전달하지 않는다',async t=>{
 const origin=await ready(t);
 for(const [path,target] of [['brand','/business/campaigns/new?entry=member'],['premier','/admin/premier']]){
   const url=origin+'/members/'+path+'?next=https://example.test&role=reviewer';
   for(const method of ['GET','HEAD']){
     const res=await fetch(url,{method,redirect:'manual'});
     assert.equal(res.status,303);
     assert.equal(res.headers.get('location'),'https://stampy-staging.onrender.com'+target+'#');
     assert.equal(res.headers.get('cache-control'),'no-store');
     assert.equal(res.headers.get('referrer-policy'),'no-referrer');
     assert.equal(res.headers.get('set-cookie'),null);
   }
   assert.equal((await fetch(url,{method:'POST',redirect:'manual'})).status,405);
 }
 assert.equal((await fetch(origin+'/members/unknown',{redirect:'manual'})).status,404);
});
test('KR12 · 안내 페이지 실제 브라우저 320~1920px와 문의 연결',async t=>{
 const origin=await ready(t),page=await chromium(t,null,{origin});
 await page.cdp('Page.navigate',{url:origin});
 await until(()=>page.evaluate("document.readyState==='complete' && !!document.querySelector('.standby-foot')"),'standby');
 await page.evaluate("document.fonts.ready.then(()=>true)");
 assert.equal(await page.evaluate("document.querySelector('.standby-foot a').href"),'mailto:'+env.SUPPORT_EMAIL);
 assert.deepEqual(await page.evaluate("Array.from(document.querySelectorAll('.standby-entry a'),a=>a.pathname)"),['/members/brand','/members/premier']);
 assert.equal(await page.evaluate("document.querySelectorAll('details summary').forEach(el=>el.click());document.querySelectorAll('details[open]').length"),2);
 for(const width of [320,360,390,430,768,1024,1440,1920]){
   await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:width<600?844:900,deviceScaleFactor:1,mobile:width<600});
   assert(await page.widthFits(),String(width));
   assert(await page.evaluate("document.querySelector('.standby-name svg').getBoundingClientRect().width >= innerWidth*.89"));
   assert(await page.evaluate("Array.from(document.querySelectorAll('a')).every(a=>a.getBoundingClientRect().height>=40)"));
 }
 assert(await page.evaluate("performance.getEntriesByType('resource').every(r=>r.name.startsWith(location.origin+'/')&&r.responseStatus<400)"));
 assert.deepEqual(page.exceptions,[]);
});
