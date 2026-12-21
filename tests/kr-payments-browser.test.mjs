import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,approve,prepare,desk,shop} from './helpers/commerce.mjs';
import {profile} from './helpers/journey.mjs';
import {kstDateText} from '../server/analytics/period.mjs';

// Each browser starts from its own verified GoTrue session. The administrator
// has already enrolled TOTP and authenticated with a fresh code through lab().
async function session(t,ctx,who,width){
  const {origin,cookies}=ctx;
  const browser=await profile(t,ctx,who,width);
  const cookie=await browser.cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies[who].stampy_sid,httpOnly:true});
  assert(cookie.success);
  return browser;
}

test('Chromium · 조직별 주문 취소, 모의 승인, 부분 환불, 정산 정정과 모집 후 잔액 환불',async t=>{
 const ctx=await setup(t),{db,clock,at}=ctx;
 await ctx.member('other','business');
 await ctx.member('reader');
 await ctx.member('late');
 const title='서울 인쇄소 탐방 기록';
 const campaign=await approve(ctx,{title,kind:'editorial',channels:['blog'],venue_id:null,recruit_start:at(0.01)});
 const brand=await session(t,ctx,'brand',390),ops=await session(t,ctx,'ops',1440);
 const reader=await session(t,ctx,'reader',375),other=await session(t,ctx,'other',1024);
 const late=await session(t,ctx,'late',360);
 async function purchase(){
  await brand.choose('확정 견적 확인');
  await brand.text('합계 53,900원');
  await brand.fields({accept:true});
  await brand.choose('주문 만들기');
  await brand.text('결제 대기 · MOCK');
  return brand.js('new URLSearchParams(location.search).get("id")');
 }
 await brand.open('/business/shop?campaign='+campaign.id);
 const cancelled=await purchase();
 await brand.choose('미결제 주문 취소');
 await brand.text('취소 · MOCK');
 await brand.choose('새 견적 받기','a');
 const id=await purchase();
 assert(id&&cancelled&&id!==cancelled);
 assert.equal((await db.query('SELECT * FROM simulated_pg')).rowCount,0);
 await brand.sweep('checkout','.policy-flow form button.btn-primary');
 await brand.choose('모의 결제 진행');
 await brand.text('권리 배정');
 await brand.text('추가 요청 가능액 53,900원');
 assert.equal(await brand.js('document.querySelectorAll("script[src*=tosspayments]").length'),0);
 const path=shop+'orders/'+id;
 await other.open('/business/orders');
 await other.text('아직 주문이 없습니다.');
 await other.denied(path,404,'NOT_FOUND');
 await other.denied(path+'/refunds',404,'NOT_FOUND',{});
 await reader.open('/experiences');
 await reader.denied(path,403,'FORBIDDEN');
 await brand.denied(desk+'finance',403,'FORBIDDEN');
 const brandPage='/business/orders?id='+id,adminPage='/admin/orders?id='+id;
 async function request(amount){
  await brand.choose('환불 요청','summary');
  assert.equal(await brand.value('[name=amount]'),String(amount===3900?53900:amount));
  await brand.fields({cause:'brand',amount,reason:'모집 일정 검토'});
  await brand.sweep('refund','form:has([name=cause]) button');
  await brand.choose('환불 검토 요청');
  await brand.text('추가 요청 가능액 0원');
  await brand.text('요청 접수 · '+amount.toLocaleString('ko-KR')+'원');
  assert.equal(await brand.js('!!document.querySelector("[name=cause]")'),false);
 }
 async function decide(action){
  await ops.fields({action,protect:true,reason:'참여자 보호 확인'},'form:has([name=protect])');
  await ops.choose('검토 결과 적용');
 }
 await request(3900);
 await brand.text('모집 공개를 보류합니다.');
 await ops.open('/admin/orders');
 await ops.fields({refund:'requested'});
 await ops.choose('필터 적용');
 await ops.check('document.querySelectorAll(".policy-flow article").length===1','orders filter');
 await ops.choose(title+' · 결제 완료','a');
 await ops.text('요청 접수 · 3,900원');
 await ops.sweep('review','form:has([name=protect]) button');
 await decide('review');
 await ops.text('검토 중 · 3,900원');
 await decide('approve');
 await ops.text('부분 환불 · MOCK');
 await ops.text('순결제 50,000원');
 await brand.open(brandPage);
 await brand.text('추가 요청 가능액 50,000원');
 await brand.choose('모집 공개 또는 예약');
 await brand.text('캠페인 예약');

 const today=kstDateText(+clock.now);
 const target='details:has(> a[href="'+adminPage+'"])';
 await ops.open('/admin/finance');
 await ops.text('총 승인액');
 await ops.check('document.querySelector(".policy-flow").innerText.includes("50,000원")','net amount');
 async function statement(reference,actual,expected){
  await ops.choose('승인 53,900원',target+' > summary',true);
  await ops.text('내부 승인 53,900원 · 환불 3,900원 · 순결제 50,000원');
  await ops.choose('시험 정산 한 건 입력',target+' summary');
  await ops.fields({reference,approved:53900,cancelled:3900,fee:900,expected:49100,due:today,received:today,actual},target);
  await ops.sweep('reconciliation',target+' form:has([name=reference]) button');
  assert.deepEqual(await ops.js('Array.from(document.querySelectorAll('+JSON.stringify(target+' form:has([name=reference]) :invalid')+'),e=>e.name)'),[]);
  await ops.choose('누적 정산 저장',target+' button');
  await ops.text(title+' · '+expected);
 }
 await statement('bank-1',49000,'차이 확인 · 차이 -100원');
 await ops.fields({match:'차이 확인'});
 await ops.choose(title+' · 차이 확인','summary',true);
 await ops.text('입금 차이');
 await ops.choose(title+' · 차이 확인','summary',true);
 await ops.fields({match:''});
 await statement('bank-2',49100,'일치 · 차이 0원');
 await ops.choose(title+' · 일치','summary',true);
 await ops.choose('정산 자료 이력','summary');
 await ops.text('bank-1');
 await ops.has('.policy-flow article h4');
 assert.deepEqual(await ops.js('Array.from(document.querySelectorAll(".policy-flow article h4"),x=>x.innerText.split(" ")[0])'),['bank-2','bank-1']);

 clock.now=new Date(at(0.02));
 await reader.open('/experiences/'+campaign.id);
 await reader.fields({channel:'blog',channelUrl:'https://example.test/blog',message:'체험 신청',plan:'후기 작성',agree:true},'#application-form');
 await reader.choose('신청 제출');
 await reader.choose('내 신청 확인','a');
 await reader.text('신청 완료');
 const activity=await reader.js('location.pathname');
 await brand.open(brandPage);
 await brand.text('권리 사용');
 await late.open('/experiences/'+campaign.id);await late.has('#application-form form');
 await request(50000);
 await ops.open(adminPage);
 await ops.text('신청 1명');
 await decide('approve');
 await ops.text('전액 환불 · MOCK');
 await ops.text('권리 운영 검토');
 await ops.text('확인 필요 · 기존 참여자 보호');
 await reader.open(activity);await reader.text('신청 완료');
 await late.denied('/campaigns/'+campaign.id+'/applications',403,'NO_ENTITLEMENT',{
  channel:'blog',channelUrl:'https://example.test/late',message:'새 신청',plan:'기록',agree:true});
 await late.open('/experiences/'+campaign.id);await late.text('현재 이 공고는 신규 신청을 받지 않아요.');
 assert.equal(await late.js('!!document.querySelector("#application-form form")'),false);
 await brand.open(brandPage);await brand.text('순결제 0원');await brand.text('추가 요청 가능액 0원');
 assert.equal(await brand.js('!!document.querySelector("[name=cause]")'),false);
 await ops.open('/admin/finance');
 await ops.text(title+' · 차이 확인');
 await ops.choose(title+' · 차이 확인','summary',true);
 await ops.text('PG 환불 차이');
 await ops.text('순결제 0원');
 await ops.choose('시험 정산 한 건 입력',target+' summary');
 await ops.fields({reference:'bank-3',approved:53900,cancelled:53900,fee:0,expected:0,due:today,actual:0,received:today},target);
 await ops.choose('누적 정산 저장',target+' button');
 await ops.text(title+' · 일치 · 차이 0원');
 await ops.open(adminPage);await ops.text('권리 운영 검토');
 await ops.choose('전체 주문','a');
 await ops.text('주문 필터');
 await ops.choose(title+' · 전액 환불','a');
 await ops.text('순결제 0원');
 await ops.text('확인 필요 · 기존 참여자 보호');
 assert.equal(await ops.js('document.body.innerText.includes("확인 필요 · 정산 차이")'),false);
 const sale=await db.query('SELECT total,jsonb_array_length(cancellations) AS n FROM simulated_pg');
 assert.deepEqual(sale.rows,[{total:53900,n:2}]);
 const events=await db.query("SELECT kind,amount FROM sale_events WHERE kind IN ('approved','issued','consumed','refunded') ORDER BY id");
 assert.deepEqual(events.rows.map(e=>[e.kind,e.amount]),[['approved',53900],['issued',0],['refunded',3900],['consumed',0],['refunded',50000]]);
 for(const browser of [brand,ops,reader,other,late]){
  await browser.park();
  assert.deepEqual([...browser.errors,...browser.exceptions],[]);
 }
});

test('Chromium · 불명확한 승인 재조회, 미개시 예약의 마감 안내와 미사용 권리 전액 회수',async t=>{
 const ctx=await setup(t),{runtime,db,clock,at}=ctx;
 const {o}=await prepare(ctx,await approve(ctx));
 const brand=await session(t,ctx,'brand',390),ops=await session(t,ctx,'ops',1440);
 const detail='/business/orders?id='+o.id,admin='/admin/orders?id='+o.id;
 const confirm=runtime.gateway.confirmPayment;
 runtime.gateway.confirmPayment=async(...args)=>({...await confirm(...args),state:'failed'});
 await brand.open(detail);
 await brand.choose('모의 결제 진행');
 await brand.text('승인 결과를 확인하고 있어요.');
 assert.equal(await brand.js('document.body.innerText.includes("새 견적 받기")'),false);
 await brand.choose('PG 상태 재조회');await brand.text('권리 배정');
 await brand.choose('모집 공개 또는 예약');await brand.text('캠페인 예약');
 clock.now=new Date(at(6));
 await ops.open(admin);await ops.text('확인 필요 · 공개 조건 확인');
 await ops.text('구매 권리는 사용되지 않았고 운영 검토가 필요해요.');
 assert.equal(await ops.js('document.body.innerText.includes("미달 대응")'),false);
 await brand.open(detail);await brand.text('모집이 열리지 않은 채 기간이 끝났어요.');
 await brand.sweep('missed reservation');
 await brand.choose('환불 요청','summary');
 await brand.fields({cause:'system',reason:'예약 기간 내 모집 미개시'});
 await brand.choose('환불 검토 요청');await brand.text('요청 접수 · 53,900원');
 await ops.open(admin);await ops.fields({action:'approve',protect:true,reason:'미사용 확인'},'form:has([name=protect])');
 await ops.choose('검토 결과 적용');await ops.text('전액 환불 · MOCK');
 await ops.text('권리 회수');
 assert.equal(await ops.js('document.body.innerText.includes("확인 필요 ·")'),false);
 await brand.open(detail);await brand.text('권리 회수');await brand.text('순결제 0원');
 await brand.denied(shop+'orders/'+o.id+'/publish',409,'INVALID_STATE',{});
 await ops.open(admin);await ops.text('권리 회수');
 assert.equal(await ops.js('document.body.innerText.includes("확인 필요 ·")'),false);
 assert.deepEqual((await db.query(`SELECT kind,amount FROM sale_events
  WHERE kind IN ('approved','issued','consumed','refunded') ORDER BY id`)).rows,
  [{kind:'approved',amount:53900},{kind:'issued',amount:0},{kind:'refunded',amount:53900}]);
 for(const browser of [brand,ops]){
  await browser.park();
  assert.deepEqual([...browser.errors,...browser.exceptions],[]);
 }
});
