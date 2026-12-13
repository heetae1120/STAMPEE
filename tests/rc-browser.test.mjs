import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {lab} from './helpers/identity.mjs';
import {chromium,until} from './helpers/chromium.mjs';

test('Chromium: record decision, register and restock a coupon, redeem, cancel, issue, reveal and register use',async t=>{
 const {origin,cookies,member,admin,db,request}=await lab(t);
 await admin();const reader=await member('reader');
 await request('ops','/admin/console/stamps/adjust',{accountId:reader.id,amount:6,reason:'검증용 보정',idempotencyKey:randomUUID()});
 const {cdp,evaluate,click,fill,waitFor,widthFits,exceptions}=await chromium(t,null,{origin});
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'window.confirm=()=>true'});
 const has=label=>until(()=>evaluate('document.body.innerText.includes('+JSON.stringify(label)+')'),label);
 const button=async label=>{
  await has(label);
  await evaluate(`[...document.querySelectorAll('button,summary')].find(b=>b.textContent.trim()===${JSON.stringify(label)}).click()`);
 };
 const visit=async(who,path,label)=>{
  await cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies[who].stampy_sid,httpOnly:true});
  await cdp('Emulation.setDeviceMetricsOverride',{width:who==='ops'?1280:390,height:880,deviceScaleFactor:1,mobile:who!=='ops'});
  await cdp('Page.navigate',{url:origin+path});
  await until(()=>evaluate('location.pathname==='+JSON.stringify(path.split('?')[0])+'&&document.readyState==="complete"'),path);
  await has(label);
  assert(await widthFits(),path);
 };
 const capture=async name=>{
   if(process.env.STAMPY_RC_SCREENSHOTS!=='1')return;
   await evaluate('document.fonts.ready.then(()=>true)');
   assert(!await evaluate('/@|[a-f0-9]{8}-[a-f0-9]{4}-/i.test(document.body.innerText)'));
   const data=await cdp('Page.captureScreenshot',{format:'jpeg',quality:84});
   await mkdir('docs/assets/owner',{recursive:true});
   await writeFile('docs/assets/owner/'+name+'.jpg',Buffer.from(data.data,'base64'));
 };
 await visit('ops','/admin/settings','결정 이력');
 await button('결정 이력');await waitFor('[name=reference]');
 await fill('[name=reference]','DOC-1');await button('결정 기록');await has('초안 DOC-1');
 await capture('settings');
 await visit('ops','/admin/operations','운영 결제 차단');
 await capture('operations');
 await visit('ops','/admin/rewards','새 상품 등록');
 await button('새 상품 등록');await waitFor('input[name=digital]');
 const enter=async data=>{
  for(const [k,v] of Object.entries(data))await fill('details[open] [name='+k+']',v);
 };
 await enter({id:'tea',name:'가상 쿠폰',cost:'3',supplier:'가상 공급처',payer:'가상 브랜드'});
 await click('input[name=digital]');await click('input[name=active]');
 await click('details[open] button');await has('재고 조정');
 await visit('ops','/admin/rewards','재고 조정');
 await button('재고 조정');await waitFor('[name=delta]');
 await enter({delta:'2',reason:'가상 입고'});await button('재고 기록 추가');await has('재고 2');
 await visit('ops','/admin/rewards','재고 2');await capture('rewards');
 await visit('reader','/rewards','스탬프 3개로 교환');
 await button('스탬프 3개로 교환');await has('재고 1개');
 await visit('reader','/my/redemptions','교환 취소');await button('교환 취소');await has('취소·환급');
 await visit('reader','/rewards','재고 2개');await button('스탬프 3개로 교환');await has('재고 1개');
 await visit('ops','/admin/rewards','교환 처리');await button('교환 처리');await waitFor('[name=voucher]');
 const secret=randomUUID().toUpperCase();
 await fill('[name=voucher]',secret);await button('지급 완료로 처리');await has('이 상태의 교환 신청이 없어요.');
 await visit('reader','/my/redemptions','쿠폰 번호 30초 보기');await button('쿠폰 번호 30초 보기');
 await until(()=>evaluate('document.body.innerText.includes('+JSON.stringify(secret)+')'),'issued code visible');
 await button('숨기기');await has('쿠폰 번호 30초 보기');
 await visit('ops','/admin/rewards?status=fulfilled','사용 확인');await button('사용 확인');await has('사용 확인됨');
 await visit('reader','/my/redemptions','사용 확인됨');
 assert.equal((await db.query('SELECT * FROM reward_vouchers WHERE used_at IS NOT NULL')).rowCount,1);
 assert.deepEqual(exceptions,[]);
});
