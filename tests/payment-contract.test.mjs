import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {paymentApproved,paymentReview} from '../server/activation.mjs';
import {trading,paymentGateway,rehearseProduction} from '../server/commerce/gateway.mjs';

const c={mode:'production',hosted:true,origin:'https://merchant.invalid',selected:{PAYMENT:'toss'}};
const e={PAYMENT_ENABLED:'true',PAYMENT_MODE:'PRODUCTION',SESSION_SECRET:randomUUID(),
 TOSS_MID:'fixture',TOSS_SECRET_KEY:'live_sk_'+randomUUID(),TOSS_CLIENT_KEY:'live_ck_'+randomUUID()};
test('production rehearsal cannot supply a live capability or choose a destination',()=>{
 assert.equal(paymentApproved(c),false);assert(Object.isFrozen(paymentReview));
 assert(Object.values(paymentReview).every(x=>x===null));
 const fixture=rehearseProduction(c,e,()=>assert.fail());
 assert(!trading('production',fixture));assert(!trading('production',{mode:'PRODUCTION'}));
 assert(!trading('production',{mode:'MOCK'}));assert(!trading('production',{mode:'TEST'}));
 assert(!trading('test',fixture));assert(!trading('staging',fixture));
 assert.equal(paymentGateway({native:true},c,e).mode,'OFF');
 assert.throws(()=>rehearseProduction(c,e,fetch));
 for(const key of ['TOSS_MID','SESSION_SECRET','TOSS_CLIENT_KEY','TOSS_SECRET_KEY'])
   assert.throws(()=>rehearseProduction(c,{...e,[key]:key==='TOSS_MID'?'bad value':'test_ck_value'},()=>{}).prepareCheckout({}),key);
});
test('offline live-key format: card confirmation, lookup, partial and full reversals, lost response and merchant mismatch',async()=>{
 const o={number:'ST_'+randomUUID(),buyer:randomUUID(),total:12000},p={payment_key:randomUUID(),operation:randomUUID()};
 const data={orderId:o.number,currency:'KRW',paymentKey:p.payment_key,totalAmount:o.total,balanceAmount:o.total,
   status:'DONE',mId:e.TOSS_MID,approvedAt:new Date().toISOString(),cancels:[]};
 const calls=[];
 const g=rehearseProduction(c,e,async req=>{
   calls.push(req);
   if(req.path.endsWith('/cancel')){
     const amount=JSON.parse(req.body).cancelAmount;
     data.cancels.push({cancelAmount:amount,canceledAt:new Date().toISOString(),transactionKey:randomUUID()});
     data.balanceAmount-=amount;data.status=data.balanceAmount?'PARTIAL_CANCELED':'CANCELED';
   }
   return Response.json(data);
 });
 const checkout=g.prepareCheckout(o);
 assert.equal(checkout.successUrl,c.origin+'/checkout/success');
 assert.equal(checkout.failUrl,c.origin+'/checkout/fail');
 assert.equal(checkout.customerKey,g.prepareCheckout(o).customerKey);
 assert(!JSON.stringify(checkout).includes(o.buyer));assert(!JSON.stringify(checkout).includes(e.TOSS_SECRET_KEY));
 assert.equal((await g.confirmPayment(o,p)).state,'approved');
 assert.equal(calls[0].path,'/v1/payments/confirm');
 assert.equal(calls[0].headers['Idempotency-Key'],p.operation);
 assert.deepEqual(JSON.parse(calls[0].body),{orderId:o.number,amount:o.total,paymentKey:p.payment_key});
 assert.equal((await g.lookupPayment(o)).balance,o.total);
 assert.equal((await g.cancelPayment(o,p,{amount:2000,id:randomUUID()})).state,'partial');
 assert.equal((await g.cancelPayment(o,p,{amount:10000,id:randomUUID()})).state,'cancelled');
 assert.equal((await g.lookupByPaymentKey(p.payment_key)).balance,0);
 data.mId='wrong';assert.equal((await g.lookupPayment(o)).state,'unknown');
 const lost=rehearseProduction(c,e,async()=>{throw Error()});
 assert.equal((await lost.confirmPayment(o,p)).state,'unknown');
 assert.equal(g.verifyWebhook(Buffer.alloc(0)),null);
});
