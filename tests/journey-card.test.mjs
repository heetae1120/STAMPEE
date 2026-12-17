import {once} from 'node:events';
import {cp,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,until} from './helpers/chromium.mjs';
import {createAppServer} from '../server/http.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {journeyTarget} from '../server/journey.mjs';
import {previewConfig} from '../scripts/journey-server.mjs';
import {checkJourneyAmount} from '../server/commerce/orders.mjs';
import {setup,approve,offer,desk,shop} from './helpers/commerce.mjs';

function environment(name='journey'){
  const j=journeyTarget(name),secret=randomBytes(32).toString('hex');
  return {APP_ENV:'test',PORT:String(j.port),STAMPY_JOURNEY:name,LAB_PASSWORD:secret,
    DATABASE_URL:`postgresql://postgres:${secret}@127.0.0.1:${j.pg}/stampy_test_journey`,
    AUTH_PROVIDER:'supabase',SUPABASE_AUTH_URL:j.authUrl,EMAIL_PROVIDER:'outbox',
    PAYMENT_MODE:'MOCK',PAYMENT_PROVIDER:'mock',PAYMENT_ENABLED:'true'};
}

test('nonzero journey orders require explicit manual MOCK, without external credentials',()=>{
  const env=environment(),args=['--owner','--social','--mock-card'];
  const runtime=previewConfig(env,args);
  const tx={mode:'test',runtime,gateway:{mode:'MOCK'}};
  checkJourneyAmount(tx,100);
  for(const args of [[],['--owner','--social'],['--mock-card=false']]){
    const disabled={...tx,runtime:previewConfig(env,args)};
    checkJourneyAmount(disabled,0);
    assert.throws(()=>checkJourneyAmount(disabled,100),{code:'PROMOTION_ONLY'});
  }
  for(const extra of [{APP_ENV:'production'},{APP_ENV:'staging'},{TOSS_MID:'external'},{PAYMENT_MODE:'TEST'},
    {RESEND_API_KEY:'external'},{NAVER_CLIENT_ID:'external'},{KAKAO_CLIENT_SECRET:'external'}])
    assert.throws(()=>previewConfig({...env,...extra},args));
  const qa=environment('qa-0123456789abcdef');
  assert.throws(()=>previewConfig(qa,args));
  const spoof=previewConfig(qa,[]);
  spoof.journey.mockCard=true;
  for(const extra of [{runtime:spoof},{runtime:{...runtime,hosted:true}},{mode:'production'},{gateway:{mode:'TEST'}}])
    assert.throws(()=>checkJourneyAmount({...tx,...extra},100),{code:'PROMOTION_ONLY'});
});

test('one mock card order, single entitlement and no stale checkout when restarted without the flag',async t=>{
  const ctx=await setup(t),{request,db,cookies,runtime}=ctx;
  // Use the disposable lab's authenticated sessions, with the manual journey
  // cookie prefix. No access to the manual database, inbox or volume.
  const j=previewConfig(environment(),['--mock-card']).journey;
  runtime.journey={namespace:j.namespace};
  for(const jar of Object.values(cookies))jar['stampy_'+j.namespace+'sid']=jar.stampy_sid;
  const brand=(path,body,status)=>request('brand',path,body,status);
  await request('ops',desk+'catalog',{family:'coupon',code:'FREECARD',version:0,spec:{
    active:true,method:'percent',value:100,maxDiscount:100000,minimum:1,limit:1,perOrg:1,first:true,free:true}});
  const free=await brand(shop+'orders',await offer(ctx,await approve(ctx),'FREECARD'));
  assert.equal(free.state,'promotion');
  assert.equal((await db.query('SELECT * FROM simulated_pg')).rowCount,0);

  const quote=await offer(ctx,await approve(ctx));
  assert(quote.amount>0);
  assert.equal((await brand(shop+'orders',{...quote,mockCard:true},422)).code,'PROMOTION_ONLY');
  runtime.journey.mockCard=j.mockCard;
  const order=await brand(shop+'orders',quote);
  const path=shop+'orders/'+order.id;
  assert.equal(order.state,'pending');
  const charge=await brand(path+'/checkout',{});
  assert.equal(charge.mode,'MOCK');
  runtime.journey.mockCard=false;
  assert.equal((await brand(path)).checkout_available,false);
  assert.equal((await brand(path+'/checkout',{},422)).code,'PROMOTION_ONLY');
  assert.equal((await brand(shop+'confirm',charge,422)).code,'PROMOTION_ONLY');
  assert.equal((await db.query('SELECT * FROM simulated_pg')).rowCount,0);
  runtime.journey.mockCard=true;
  await brand(shop+'confirm',{...charge,amount:charge.amount+1},422);
  await Promise.all([brand(shop+'confirm',charge),brand(shop+'confirm',charge)]);
  const paid=await brand(path);
  assert.equal(paid.approved_amount,quote.amount);
  assert.equal(paid.entitlement,'assigned');
  assert.equal(paid.events.filter(e=>e.kind==='issued').length,1);
  assert.equal((await db.query('SELECT * FROM simulated_pg')).rowCount,1);
  assert.equal((await brand(path+'/publish',{})).state,'scheduled');
});

test('Chromium · manual mock card quote, single approval and campaign reservation',async t=>{
  const ctx=await setup(t),campaign=await approve(ctx);
  const {db,runtime,cookies,clock}=ctx;
  const dir=await mkdtemp(join('.stampy-local','qa-card-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await cp('dist',join(dir,'web'),{recursive:true});
  // Reuse only this disposable fixture's database and verified brand session.
  // Opening a fresh listener exercises the server-generated journey meta tag.
  runtime.journey={...previewConfig(environment(),['--mock-card']).journey,dir};
  const app=createAppServer(db,{mode:'test',runtime,clock:()=>clock.now});
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>new Promise(resolve=>{app.close(resolve);app.closeAllConnections()}));
  const origin=runtime.origin='http://127.0.0.1:'+app.address().port;
  const {cdp,click,waitFor,evaluate,widthFits,exceptions}=await chromium(t,null,{origin});
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert((await cdp('Network.setCookie',{url:origin,name:'stampy_journey_sid',value:cookies.brand.stampy_sid,httpOnly:true})).success);
  await cdp('Page.navigate',{url:origin+'/business/shop?campaign='+campaign.id});
  const text=label=>until(()=>evaluate('document.body.innerText.includes('+JSON.stringify(label)+')'),label);
  const button=async label=>{
    const find='[...document.querySelectorAll("button")].find(b=>!b.disabled&&b.textContent.trim()==='+JSON.stringify(label)+')';
    await until(()=>evaluate('!!('+find+')'),label);
    await evaluate(find+'.click()');
  };
  await waitFor('meta[name="stampy-journey"][data-mock-card="true"]');
  await text('쿠폰 코드를 비워 두면');
  await button('확정 견적 확인');
  await waitFor('[name=accept]');
  await click('[name=accept]');
  await button('주문 만들기');
  await text('모의 카드로 이 모집 1건만 승인해요.');
  assert(await widthFits());
  await button('모의 결제 진행');
  await text('결제 완료');
  await button('모집 공개 또는 예약');
  await text('캠페인 예약');
  assert.equal(await evaluate("document.querySelectorAll('script[src*=tosspayments]').length"),0);
  assert(await widthFits());
  assert.deepEqual(exceptions,[]);
  const {rows}=await db.query(`SELECT o.mode,o.total,p.approved_amount,r.state FROM sale_orders o
    JOIN sale_payments p ON p.order_id=o.id JOIN sale_rights r ON r.order_id=o.id WHERE o.campaign_id=$1`,[campaign.id]);
  assert.deepEqual(rows,[{mode:'MOCK',total:53900,approved_amount:53900,state:'assigned'}]);
  assert.equal((await db.query('SELECT * FROM simulated_pg')).rowCount,1);
});
