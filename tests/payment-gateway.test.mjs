import test from 'node:test';
import assert from 'node:assert/strict';
import {paymentGateway} from '../server/commerce/gateway.mjs';
import {config} from '../server/config.mjs';
test('Production rejects Mock and exposes no payment methods even with all flags set',()=>{
 const production={APP_ENV:'production',APP_BASE_URL:'https://app.invalid',DATABASE_URL:'postgres://db.invalid/isolated',
  PAYMENT_ENABLED:'true',PAYMENT_TEST_APPROVED:'true'};
 assert.throws(()=>config({...production,PAYMENT_PROVIDER:'mock',PAYMENT_MODE:'MOCK'}),/Invalid PAYMENT/);
 for(const PAYMENT_MODE of ['OFF','MOCK','TEST','PRODUCTION']){
  const env={...production,PAYMENT_PROVIDER:'toss',PAYMENT_MODE};
  const gateway=paymentGateway({native:true},config(env),env,()=>assert.fail('unexpected gateway call'));
  assert.deepEqual(gateway,{mode:'OFF'});
 }
});
test('Toss TEST transport shape, redirect safety, status and environment isolation without network',async()=>{
 const c={mode:'staging',hosted:true,selected:{PAYMENT:'toss'},origin:'https://staging.example.test'};
 const e={TOSS_MID:'local',TOSS_WEBHOOK_SECRET:crypto.randomUUID(),TOSS_CLIENT_KEY:'test_ck_stub',TOSS_SECRET_KEY:'test_sk_stub',PAYMENT_MODE:'TEST',PAYMENT_ENABLED:'true',PAYMENT_TEST_APPROVED:'true'};
 const db={native:true},requests=[];
 const g=paymentGateway(db,c,e,async(url,init)=>{
  requests.push([url,init]);
  return Response.json({mId:'local',orderId:'order',currency:'KRW',status:'DONE',totalAmount:13,paymentKey:'sample',balanceAmount:13,receipt:{url:'https://unrelated.example.test'}});
 });
 const o={number:'order',total:13},p={payment_key:'sample',operation:'stable'};
 assert.equal(g.mode,'TEST');
 assert(!JSON.stringify(g.prepareCheckout(o)).includes(e.TOSS_SECRET_KEY));
 assert.equal((await g.confirmPayment(o,p)).state,'approved');
 assert.equal((await g.lookupPayment(o)).receipt,null);
 await g.cancelPayment(o,p,{id:'stable-cancel',amount:5});
 assert.deepEqual(requests.map(([url])=>new URL(url).pathname),['/v1/payments/confirm','/v1/payments/orders/order','/v1/payments/sample/cancel']);
 assert.equal(requests[2][1].headers['Idempotency-Key'],'stable-cancel');
 assert.equal(requests[0][1].redirect,'error');
 assert.equal(paymentGateway(db,{...c,mode:'production'},e).mode,'OFF');
 assert.equal(paymentGateway(db,c,{...e,TOSS_SECRET_KEY:''}).mode,'OFF');
 assert.equal(paymentGateway(db,c,{...e,PAYMENT_MODE:'MOCK'}).mode,'OFF');
 assert.equal(paymentGateway(db,c,{...e,PAYMENT_TEST_APPROVED:'false'}).mode,'OFF');
 assert.equal(g.verifyWebhook({status:'DONE'}),null);
 assert.equal((await paymentGateway(db,c,e,async()=>{throw Error()}).confirmPayment(o,p)).state,'unknown');
});
