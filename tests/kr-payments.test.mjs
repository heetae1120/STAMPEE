import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setup,approve,offer,prepare,pay,desk,shop} from './helpers/commerce.mjs';
import {reconcile} from '../server/commerce/payments.mjs';
import {kstDateText,kstDay} from '../server/analytics/period.mjs';

const request=amount=>({amount,key:randomUUID(),reason:'시험 일정 변경',cause:'brand'});
const decide=(amount,campaign='approved')=>({action:'approve',amount,campaign,protect:true,reason:'기존 참여자 일정 유지'});
const application={agree:true,channel:'blog',channelUrl:'https://example.test/blog',message:'신청',plan:'후기',availability:'주말'};

test('결제 환경 전환 · 주문, 작업함, 견적, 취소와 환불 심사 격리',async t=>{
 const ctx=await setup(t),{request:r,runtime,db}=ctx;
 const paid=await pay(ctx,await approve(ctx));
 const f=await r('brand',shop+'orders/'+paid.id+'/refunds',request(3000));
 await r('ops',desk+'catalog',{family:'coupon',code:'LOCAL',version:0,spec:{active:true,method:'fixed',value:1000,
  maxDiscount:1000,minimum:1,limit:1,perOrg:1,first:false,free:false}});
 const pending=await prepare(ctx,await approve(ctx),'LOCAL'),c=await approve(ctx);
 assert.equal((await r('ops',desk+'catalog')).claims.length,1);
 const gateway=runtime.gateway;
 runtime.gateway={mode:'OFF'};
 assert.equal((await r('ops',desk+'catalog')).claims.length,0);
 const quote=await offer(ctx,c,'LOCAL');
 assert.equal((await r('brand',shop+'orders')).length,0);
 assert.equal((await r('ops',desk+'orders')).length,0);
 assert.equal((await r('ops',desk+'finance')).summary.gross,0);
 assert.equal((await r('ops','/admin/console/inbox?kind=sale_refund')).items.length,0);
 await r('brand',pending.path,undefined,404);
 await r('brand',pending.path+'/cancel',{},404);
 await r('ops',desk+'orders/'+paid.id+'/refunds/'+f.id,{action:'reject',reason:'중단'},404);
 await r('brand',shop+'orders',quote,403);
 runtime.gateway=gateway;
 assert.equal((await r('brand',shop+'quote',{campaign:c.id,product:'STARTER',coupon:'LOCAL'},409)).code,'COUPON_LIMIT');
 assert.equal((await r('brand',shop+'orders',quote,409)).code,'REQUOTE');
 assert.equal((await r('brand',pending.path)).state,'pending');
 assert.equal((await r('ops','/admin/console/inbox?kind=sale_refund')).items.length,1);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM sale_rights')).rows[0].n,1);
});

test('환불 재요청 · 동일 입력 재시도와 유형 변경 구분, 같은 시각의 접수 순서와 잔액',async t=>{
 const ctx=await setup(t),{request:r}=ctx;
 const o=await pay(ctx,await approve(ctx)),path=shop+'orders/'+o.id;
 const body=request(3900),f=await r('brand',path+'/refunds',body);
 assert.equal((await r('brand',path+'/refunds',{...body,cause:'system'},409)).code,'REFUND_CONFLICT');
 assert.deepEqual(await r('brand',path+'/refunds',{...body,reason:'  '+body.reason+' ',key:body.key.toUpperCase()}),f);
 await r('ops',desk+'orders/'+o.id+'/refunds/'+f.id,decide(body.amount));
 const rest=await r('brand',path);
 assert.equal(rest.refundable,50000);
 const next=await r('brand',path+'/refunds',request(50000));
 const held=await r('brand',path);
 assert.equal(held.refund,'requested');
 assert.equal(held.refundable,0);
 assert.deepEqual(held.refunds.map(x=>x.id),[f.id,next.id]);
 assert.equal((await r('ops',desk+'orders?refund=requested')).length,1);
 await r('ops',desk+'orders/'+o.id+'/refunds/'+next.id,{action:'reject',reason:'금액 재확인'});
 assert.equal((await r('brand',path)).refundable,50000);
 assert.equal((await r('ops',desk+'orders?refund=rejected')).length,1);
});

test('승인 조회 지연 · 확정된 부분 취소보다 오래된 승인 응답으로 차이를 만들지 않는다',async t=>{
 const ctx=await setup(t),{request:r,runtime,db,clock}=ctx;
 const o=await pay(ctx,await approve(ctx)),p=desk+'orders/'+o.id;
 const f=await r('brand',shop+'orders/'+o.id+'/refunds',request(1000));
 const gate=Promise.withResolvers(),snapshot=Promise.withResolvers();
 const slow={...runtime.gateway,reconcilePayment:async order=>{
  const prior=await runtime.gateway.lookupPayment(order);
  snapshot.resolve();
  await gate.promise;
  return prior;
 }};
 const reading=reconcile(db,slow,o.id,clock.now.toISOString());
 await snapshot.promise;
 try{await r('ops',p+'/refunds/'+f.id,decide(1000))}finally{gate.resolve()}
 assert.equal((await reading).verified,false);
 const latest=await r('ops',p);
 assert.equal(latest.refunded,1000);
 assert.deepEqual(latest.alerts,[]);
 assert.equal((await r('ops',p+'/recover',{})).verified,true);
});

test('모집 중 환불 · 거래 불일치와 불명확한 취소 때 신규 신청 보류, 조회 복구와 기존 신청 보호',async t=>{
 const ctx=await setup(t),{request:r,clock,at,runtime,db}=ctx;
 for(const who of ['first','next','last'])await ctx.member(who);
 const c=await approve(ctx,{recruit_start:at(0.01)}),o=await pay(ctx,c);
 const path=shop+'orders/'+o.id,admin=desk+'orders/'+o.id,apply='/campaigns/'+c.id+'/applications';
 await r('brand',path+'/publish',{});
 clock.now=new Date(at(0.02));
 const a=await r('first',apply,application);
 const g=runtime.gateway,lookup=g.reconcilePayment,cancel=g.cancelPayment;
 g.reconcilePayment=async order=>({...await lookup(order),balance:1});
 assert.equal((await r('brand',path+'/recover',{})).verified,false);
 assert.equal((await r('next',apply,application,403)).code,'NO_ENTITLEMENT');
 await r('brand',path+'/refunds',request(1000),409);
 g.reconcilePayment=lookup;
 await r('ops',admin+'/recover',{});
 const f=await r('brand',path+'/refunds',request(1000));
 g.cancelPayment=async(...args)=>{await cancel(...args);throw Error('응답 유실')};
 assert.equal((await r('ops',admin+'/refunds/'+f.id,decide(1000,'open'))).state,'unknown');
 assert.equal((await r('brand',path)).reserved,1000);
 assert.equal((await r('next',apply,application,403)).code,'NO_ENTITLEMENT');
 g.cancelPayment=cancel;
 assert.equal((await r('ops',admin+'/recover',{})).state,'partial');
 const b=await r('next',apply,application);
 const rest=o.total-1000;
 const second=await r('brand',path+'/refunds',request(rest));
 await r('ops',admin+'/refunds/'+second.id,decide(rest,'open'));
 assert.equal((await r('brand',path)).entitlement,'review_required');
 assert.equal((await r('last',apply,application,403)).code,'NO_ENTITLEMENT');
 for(const id of [a.id,b.id])assert.equal((await db.query('SELECT status FROM applications WHERE id=$1',[id])).rows[0].status,'applied');
 assert.equal((await db.query('SELECT cancellations FROM simulated_pg')).rows[0].cancellations.length,2);
});

test('정산 선도착 · 일괄 실패 롤백, 승인 복구 후 재대사, 입금 미확인과 정정 이력',async t=>{
 const ctx=await setup(t),{request:r,db,clock,runtime}=ctx;
 const {o,path,payment}=await prepare(ctx,await approve(ctx));
 const second=await pay(ctx,await approve(ctx));
 const date=kstDateText(+clock.now),ops=desk+'orders/'+o.id;
 const row={reference:'pre',mode:'MOCK',number:payment.orderId,approved:53900,cancelled:0,fee:900,expected:53000,due:date,received:null,actual:null};
 const submit=(rows,status)=>r('ops',desk+'statements',{rows},status);
 const detail=async()=> (await r('ops',desk+'finance')).settlements.find(x=>x.id===o.id);
 await submit([row,{...row,number:second.number}],409);
 assert.equal((await db.query('SELECT * FROM sale_statements')).rowCount,0);
 await submit([{...row,mode:'TEST'}],403);
 const confirm=runtime.gateway.confirmPayment;
 runtime.gateway.confirmPayment=async(...args)=>{await confirm(...args);throw Error('응답 유실')};
 await r('brand',shop+'confirm',payment);
 await submit([row]);
 assert.equal((await r('brand',path)).entitlement,null);
 assert((await r('ops',ops)).alerts.some(x=>x.kind==='settlement'));
 assert.equal((await r('ops',ops+'/recover',{})).state,'paid');
 assert.deepEqual((await r('ops',ops)).alerts,[]);
 const pending=await detail();
 assert.equal(pending.match,'미확인');assert.equal(pending.difference,null);
 await submit([{...row,reference:'zero',actual:0,received:date}]);
 assert.equal((await detail()).difference,-53000);
 await submit([{...row,reference:'other',actual:0,received:date}],409);
 await submit([{...row,reference:'matched',actual:53000,received:date}]);
 assert.equal((await detail()).match,'일치');
 assert.equal((await db.query('SELECT * FROM sale_statements')).rowCount,3);
 await r('brand',ops+'/statements',undefined,403);
 const history=await r('ops',ops+'/statements');
 assert.deepEqual(history.map(s=>s.actual),[53000,0,null]);
 assert(history.every(s=>!('imported_by' in s)));
 assert.deepEqual((await r('ops',ops)).alerts,[]);
});

test('승인 의도 없는 승인 증거 · 권리 발급 없이 보류하고 재승인과 재주문 차단',async t=>{
 const ctx=await setup(t),{request:r,runtime,db}=ctx;
 const c=await approve(ctx),{payment,path,o}=await prepare(ctx,c);
 const g=runtime.gateway;
 g.reconcilePayment=async()=>({state:'approved',number:payment.orderId,key:payment.paymentKey,total:payment.amount,
  balance:payment.amount,approvedAt:ctx.at(0),cancellations:[]});
 assert.equal((await r('ops',desk+'orders/'+o.id+'/recover',{})).verified,false);
 const held=await r('brand',path);
 assert.equal(held.checkout_available,false);
 assert.equal(held.entitlement,null);
 await r('brand',path+'/checkout',{},409);
 await r('brand',shop+'confirm',payment,409);
 await r('brand',path+'/cancel',{},409);
 ctx.clock.now=new Date(ctx.at(.3));
 assert.equal((await r('brand',path)).state,'expired');
 assert.equal((await r('brand',shop+'orders',await offer(ctx,c),409)).code,'UNEXPECTED_APPROVAL');
 assert.equal((await db.query('SELECT * FROM simulated_pg')).rowCount,0);
 assert.equal((await db.query('SELECT * FROM sale_rights')).rowCount,0);
});

test('조회와 승인 경합 · 선행 조회 때문에 정상 승인에 경고를 만들지 않는다',async t=>{
 const ctx=await setup(t),{request:r,runtime,db,clock}=ctx;
 const {payment,o}=await prepare(ctx,await approve(ctx));
 const gateway={...runtime.gateway,reconcilePayment:async order=>{
  await r('brand',shop+'confirm',payment);
  return runtime.gateway.lookupPayment(order);
 }};
 await reconcile(db,gateway,o.id,clock.now.toISOString());
 const paid=await r('ops',desk+'orders/'+o.id);
 assert.equal(paid.state,'paid');
 assert.deepEqual(paid.alerts,[]);
});

test('승인 결과 재조회 · 통신 실패 뒤 확인된 거절은 경고를 해소하고 재주문 허용',async t=>{
 const ctx=await setup(t),{request:r,runtime}=ctx;
 const c=await approve(ctx),{path,payment,o}=await prepare(ctx,c);
 runtime.gateway.confirmPayment=async()=>{throw Error('timeout')};
 await r('brand',shop+'confirm',payment);
 assert.equal((await r('brand',path)).payment,'unknown');
 runtime.gateway.reconcilePayment=async()=>({state:'failed',number:payment.orderId,key:payment.paymentKey,total:payment.amount,balance:payment.amount});
 assert.equal((await r('brand',path+'/recover',{})).state,'cancelled');
 assert.deepEqual((await r('ops',desk+'orders/'+o.id)).alerts,[]);
 assert.equal((await prepare(ctx,c)).o.state,'pending');
});

test('환불 처리와 재조회 경합 · 동일 취소가 먼저 반영돼도 응답과 이력은 한 번만 확정',async t=>{
 const ctx=await setup(t),{request:r,runtime,db}=ctx;
 const o=await pay(ctx,await approve(ctx)),path=shop+'orders/'+o.id;
 const f=await r('brand',path+'/refunds',request(1000));
 const cancel=runtime.gateway.cancelPayment;
 runtime.gateway.cancelPayment=async(...args)=>{
  const proof=await cancel(...args);
  await r('brand',path+'/recover',{});
  return proof;
 };
 const result=await r('ops',desk+'orders/'+o.id+'/refunds/'+f.id,decide(1000));
 assert.deepEqual(result,{verified:true,state:'succeeded'});
 assert.equal((await r('brand',path)).refunded,1000);
 assert.equal((await db.query("SELECT * FROM sale_events WHERE kind='refunded'")).rowCount,1);
});

test('예약 기한 경과 · 모집을 열지 못한 주문은 권리 소진 없이 마감하고 검토한다',async t=>{
 const ctx=await setup(t),{request:r,db,clock,at}=ctx;
 const c=await approve(ctx),o=await pay(ctx,c),path=shop+'orders/'+o.id;
 await r('brand',path+'/publish',{});
 clock.now=new Date(at(6));
 const admin=desk+'orders/'+o.id;
 const late=await r('ops',admin);
 assert.equal(late.campaign_state,'closed');
 assert.equal(late.entitlement,'review_required');
 assert.deepEqual(late.alerts.map(a=>a.kind),['publication']);
 assert.equal((await r('ops','/admin/console/inbox?kind=shortfall')).items.length,0);
 await r('ops',admin+'/shortfall',{action:'reopen',protect:true,reason:'마감 후 확인',version:late.campaign_version,end:at(6.5)},409);
 assert.equal((await db.query("SELECT 1 FROM sale_events WHERE kind='consumed'")).rowCount,0);
 const f=await r('brand',path+'/refunds',request(o.total));
 await r('ops',admin+'/refunds/'+f.id,decide(o.total,'closed'));
 const refunded=await r('ops',admin);
 assert.equal(refunded.entitlement,'revoked');
 assert.deepEqual(refunded.alerts,[]);
});

test('예약 환불 · 시작을 차단한 뒤 전액 환불되면 공개 경고만 닫고 정산 차이는 유지한다',async t=>{
 const ctx=await setup(t),{request:r,clock,at}=ctx;
 const o=await pay(ctx,await approve(ctx)),path=shop+'orders/'+o.id,admin=desk+'orders/'+o.id;
 await r('brand',path+'/publish',{});
 const date=kstDateText(+clock.now);
 await r('ops',desk+'statements',{rows:[{reference:'before',mode:'MOCK',number:o.number,approved:o.total,
  cancelled:0,fee:0,expected:o.total,actual:o.total,due:date,received:date}]});
 const f=await r('brand',path+'/refunds',request(o.total));
 clock.now=new Date(at(1));
 const blocked=await r('ops',admin);
 assert.equal(blocked.campaign_state,'scheduled');
 assert.deepEqual(blocked.alerts.map(a=>a.kind),['publication']);
 await r('ops',admin+'/refunds/'+f.id,decide(o.total,'scheduled'));
 await r('brand',path+'/publish',{},409);
 const final=await r('ops',admin);
 assert.equal(final.campaign_state,'cancelled');
 assert.equal(final.entitlement,'revoked');
 assert.deepEqual(final.alerts.map(a=>a.kind),['settlement']);
 assert.equal((await r('ops',desk+'finance')).summary.net,0);
});

test('미달 대응 · 거래 불일치와 모집 중지 중에는 연장·재개를 보류하고 복구 뒤 한 번만 권리를 쓴다',async t=>{
 const ctx=await setup(t),{request:r,db,clock,at,runtime}=ctx;
 const o=await pay(ctx,await approve(ctx)),admin=desk+'orders/'+o.id;
 await r('brand',shop+'orders/'+o.id+'/publish',{});
 clock.now=new Date(at(1));
 const {campaign_version:version}=await r('ops',admin);
 const extend={action:'extend',version,end:at(6.2),protect:true,reason:'추가 모집'};
 const lookup=runtime.gateway.reconcilePayment;
 runtime.gateway.reconcilePayment=async order=>({...await lookup(order),balance:1});
 assert.equal((await r('ops',admin+'/recover',{})).verified,false);
 await r('ops',admin+'/shortfall',extend,409);
 clock.now=new Date(at(6));
 const closed=await r('ops',admin);
 assert.equal(closed.campaign_state,'closed');
 const reopen={...extend,action:'reopen',version:closed.campaign_version};
 await r('ops',admin+'/shortfall',reopen,409);
 runtime.gateway.reconcilePayment=lookup;
 assert.equal((await r('ops',admin+'/recover',{})).verified,true);
 const pause=value=>db.query("UPDATE platform_settings SET value=$1::jsonb WHERE key='pause.recruitment'",[value]);
 await pause(true);
 await r('ops',admin+'/shortfall',reopen,503);
 await pause(false);
 await r('ops',admin+'/shortfall',reopen);
 assert.equal((await r('ops',admin)).campaign_state,'open');
 assert.equal((await db.query("SELECT 1 FROM sale_events WHERE kind='consumed'")).rowCount,1);
});

test('승인 응답 · 취소 내역을 동반한 거절은 재결제 없이 조회로 복구한다',async t=>{
 const ctx=await setup(t),{request:r,runtime,db}=ctx;
 const c=await approve(ctx),{payment,path}=await prepare(ctx,c);
 const confirm=runtime.gateway.confirmPayment;
 runtime.gateway.confirmPayment=async(...args)=>({...await confirm(...args),state:'failed',balance:payment.amount-1,
  cancellations:[{ref:'inconsistent',amount:1,at:ctx.at(0)}]});
 assert.equal((await r('brand',shop+'confirm',payment)).state,'processing');
 assert.equal((await r('brand',path)).entitlement,null);
 await r('brand',shop+'orders',await offer(ctx,c),409);
 assert.equal((await r('brand',path+'/recover',{})).state,'paid');
 assert.equal((await r('brand',path)).entitlement,'assigned');
 assert.equal((await db.query('SELECT 1 FROM simulated_pg')).rowCount,1);
});

test('한국 시각 자정 환불 · 일별 승인·환불과 주문일 기준 정산을 구분한다',async t=>{
 const ctx=await setup(t),{request:r,clock}=ctx;
 const o=await pay(ctx,await approve(ctx)),path=shop+'orders/'+o.id;
 const midnight=kstDay(+clock.now)+86400000;
 const f=await r('brand',path+'/refunds',request(3900));
 clock.now=new Date(midnight);
 await r('ops',desk+'orders/'+o.id+'/refunds/'+f.id,decide(3900));
 const date=kstDateText(midnight);
 await r('ops',desk+'statements',{rows:[{reference:'next-day',number:o.number,mode:'MOCK',approved:o.total,
  cancelled:3900,fee:900,expected:49100,actual:49100,due:date,received:date}]});
 const prior=await r('ops',desk+'finance?period=yesterday');
 const today=await r('ops',desk+'finance?period=today');
 assert.deepEqual([prior.summary.gross,prior.summary.refunded,prior.summary.net],[53900,0,53900]);
 assert.deepEqual([today.summary.gross,today.summary.refunded,today.summary.net],[0,3900,-3900]);
 assert.equal(today.settlements.length,0);
 assert.deepEqual(prior.settlements.map(x=>[x.id,x.net,x.match]),[[o.id,50000,'일치']]);
 assert.equal((await r('ops',desk+'finance?period=all')).summary.net,50000);
});
