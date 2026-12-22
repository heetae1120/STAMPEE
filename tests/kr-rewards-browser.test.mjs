import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setup,prepare,desk} from './helpers/commerce.mjs';
import {standardCampaign} from './helpers/server.mjs';
import {profile} from './helpers/journey.mjs';
import {drainMail} from '../server/transaction-mail.mjs';

test('Chromium · 리뷰 승인부터 취소·반려 환급, 디지털 지급, 사용 확인, 알림 수신과 권한 격리까지',async t=>{
 const ctx=await setup(t),{request:r,db,origin,cookies}=ctx;
 for(const who of ['rookie','active','excellent'])await ctx.member(who);
 await r('ops',desk+'catalog',{family:'coupon',code:'TRIAL',version:0,spec:{
   active:true,method:'percent',value:100,maxDiscount:100000,minimum:1,limit:1,perOrg:1,first:true,free:true}});
 ctx.purchase=async c=>assert.equal((await prepare(ctx,c,'TRIAL')).o.state,'promotion');
 const request=async(who,path,body,...rest)=>{
   if(path.endsWith('/selection'))await r('brand',path.replace('/manage/','/business/').replace('/selection','/candidates'),{ids:body.ids});
   return r(who,path,body,...rest);
 };
 await standardCampaign({...ctx,request},{organization_id:ctx.brand.organization_id});
 const dashboard=()=>r('rookie','/reviewer/dashboard');
 const before=await dashboard();
 assert.equal(before.stampTotals.earn,3);
 assert.equal(before.stickers.length,1);
 // Distinct GoTrue sessions, including the freshly enrolled TOTP administrator.
 ctx.hits=[];
 async function session(who,width){
  const browser=await profile(t,ctx,who,width);
  assert((await browser.cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies[who].stampy_sid,httpOnly:true})).success);
  await browser.cdp('Page.addScriptToEvaluateOnNewDocument',{source:'window.confirm=()=>true'});
  return browser;
 }
 const ops=await session('ops',1440),reader=await session('rookie',390);
 const second=await session('active',375),brand=await session('brand',1024);
 await brand.open('/business/orders');
 await brand.text('주문');
 await brand.denied('/reviewer/rewards',403,'FORBIDDEN');
 await brand.denied('/admin/console/rewards',403,'FORBIDDEN');
 const consolePath='/admin/rewards',mine='/reviewer/redemptions',notices='/my/notifications?group=rewards';
 await ops.open(consolePath);
 await ops.choose('새 상품 등록','summary');
 await ops.fields({id:'tea',name:'다원 산책권',cost:3,perAccountLimit:1,unitCost:1000,
   digital:true,supplier:'시험 공급처',payer:'시험 부담',active:true},'details[open] form');
 await ops.sweep('register','details[open] form button');
 await ops.choose('상품 등록');
 await ops.text('재고 조정');
 await ops.open(consolePath);
 await ops.choose('재고 조정','summary');
 await ops.fields({delta:1,reason:'시험 입고'},'details[open] form');
 await ops.choose('재고 기록 추가');
 await ops.text('재고 기록 합계 1개');
 await second.open('/rewards');
 await second.text('스탬프 3개 부족');
 // Keep a shop open while the operator changes the offer without increasing its cost.
 await reader.open('/rewards');
 await reader.text('다원 산책권');
 await ops.open(consolePath);
 await ops.choose('상품 수정','summary');
 await ops.fields({name:'다원 주말 산책권'},'details[open] form');
 await ops.choose('상품 저장');
 await ops.text('다원 주말 산책권');
 await reader.choose('스탬프 3개로 교환');
 await reader.text('상품 정보가 바뀌었어요.');
 assert.equal(reader.errors.shift(),'409 /api/v1/reviewer/rewards/tea/redeem');
 assert.equal((await dashboard()).balance,3);
 assert.equal((await db.query('SELECT * FROM reward_redemptions')).rowCount,0);
 await reader.choose('최신 상품 확인');
 await reader.text('다원 주말 산책권');
 async function redeem(sweep=false){
  if(!sweep)await reader.open('/rewards');
  await reader.text('재고 1개');
  if(sweep)await reader.sweep('shop','.rv-reward-foot button');
  await reader.choose('스탬프 3개로 교환');
  await reader.text('품절');
  await reader.choose('이 교환 내역 보기','a');
  await reader.text('교환 취소');
  const id=await reader.js('new URLSearchParams(location.search).get("id")');
  assert(id);
  return id;
 }
 const first=await redeem(true);
 await reader.sweep('pending','.rv-list form button');
 await reader.denied('/admin/console/rewards',403,'FORBIDDEN');
 await second.denied(mine+'?id='+first,404,'NOT_FOUND');
 await second.denied(mine+'/'+first+'/cancel',404,'NOT_FOUND',{});
 await reader.choose('교환 취소');
 await reader.text('취소·환급');
 const toggle=async muted=>{
   await reader.open(notices);
   await reader.click('[name=enabled][value=rewards]');
   await reader.choose('수신 설정 저장');
   await reader.text('저장했어요.');
   assert.equal((await dashboard()).profile.muted.includes('rewards'),muted);
 };
 await toggle(true);
 const rejected=await redeem();
 await ops.open(consolePath+'?status=all&id='+rejected);
 await ops.text('예약 1개');
 await ops.choose('교환 처리','summary');
 await ops.fields({reason:'공급처 요청으로 반려'},'form:has(textarea[name=reason])');
 await ops.choose('반려하고 환급');
 await ops.text('반려·환급');
 await reader.open('/my/redemptions?id='+rejected);
 await reader.text('공급처 요청으로 반려');
 await toggle(false);
 assert(!(await r('rookie','/reviewer/inbox')).some(x=>x.subject===rejected));
 const final=await redeem(),secret=randomUUID().toUpperCase();
 await ops.open(consolePath);
 await ops.choose('교환 처리','summary');
 await ops.fields({voucher:secret,expires:'2099-01-01'},'details[open] form');
 await ops.sweep('fulfill','form:has(input[name=voucher]) button');
 await ops.choose('지급 완료로 처리');
 await ops.text('지급 누계 1개');
 // A busy activity feed must not bury an older reward or inherit its read status.
 await db.query(`INSERT INTO notifications(id,account_id,kind,subject,message)
   SELECT gen_random_uuid(),account_id,'review_due',gen_random_uuid()::text,'기한 안내'
   FROM reward_redemptions CROSS JOIN generate_series(1,101) WHERE id=$1`,[final]);
 await reader.open('/my/notifications?group=activity');
 await reader.choose('이전 알림','a');
 await reader.text('최신 알림');
 await reader.text('기한 안내');
 await reader.choose('보상과 업적','a');
 await reader.choose('선택한 범위 모두 읽음');
 await reader.check('!document.body.innerText.includes("선택한 범위 모두 읽음") && document.querySelector(".rv-list small")?.innerText.includes("읽음")','reward read scope');
 assert.equal((await db.query("SELECT * FROM notifications WHERE message='기한 안내' AND read_at IS NULL")).rowCount,101);
 await reader.open(notices);
 await reader.choose('교환이 완료됐어요','a',true);
 await reader.text('쿠폰 번호 30초 보기');
 assert.equal(await reader.js('new URLSearchParams(location.search).get("id")'),final);
 await second.denied(mine+'/'+final+'/reveal',404,'NOT_FOUND',{});
 await reader.choose('쿠폰 번호 30초 보기');
 await reader.text('숨기기');
 const visible=()=>reader.js('document.body.innerText.includes('+JSON.stringify(secret)+')');
 assert(await visible());
 await reader.choose('숨기기');
 await reader.text('쿠폰 번호 30초 보기');
 assert(!await visible());
 await ops.open(consolePath+'?status=fulfilled');
 await ops.choose('사용 확인');
 await ops.text('사용 확인됨');
 await reader.open(notices);
 await reader.choose('사용이 확인됐어요','a',true);
 await reader.text('사용 확인됨');
 await reader.denied(mine+'/'+final+'/reveal',404,'NOT_FOUND',{});
 await reader.open('/my/stamps');
 await reader.text('취소·반려 환급');
 await reader.sweep('wallet','a.ui-stat[href="/my/redemptions"]');
 const wallet=await dashboard();
 assert.equal(wallet.balance,0);
 assert.equal(wallet.stickers.length,1);
 assert.deepEqual(wallet.stampTotals,{earn:3,spend:-9,refund:6,adjust:0,legacy_adjust:0,expire:0});
 assert.equal((await db.query('SELECT * FROM reward_stock_movements')).rowCount,6);
 await drainMail(db,ctx.runtime,async()=>new Response(null,{status:503}));
 await ops.open('/admin/operations');
 await ops.text('접수 불명');
 await ops.text('재고 차이 0');
 await ops.sweep('ops');
 for(const b of [ops,reader,second,brand]){
   await b.park();
   assert.deepEqual([...b.errors,...b.exceptions],[]);
 }
});
