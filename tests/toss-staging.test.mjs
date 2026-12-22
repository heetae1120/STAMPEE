import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {config} from '../server/config.mjs';
import {paymentGateway,trading} from '../server/commerce/gateway.mjs';
import {verifier,webhookConfig} from '../server/commerce/webhook.mjs';

const db={native:true};
const key=()=>randomBytes(32).toString('hex');
function staging(){
 return {APP_ENV:'staging',APP_BASE_URL:'https://merchant.invalid',DATABASE_URL:'postgres://db.invalid/stage',
   AUTH_PROVIDER:'supabase',STORAGE_PROVIDER:'supabase',SUPABASE_URL:'https://project.invalid',SESSION_SECRET:key(),
   PAYMENT_PROVIDER:'toss',PAYMENT_MODE:'TEST',PAYMENT_ENABLED:'true',PAYMENT_TEST_APPROVED:'true',
   TOSS_MID:'unit-shop',TOSS_CLIENT_KEY:'test_ck_'+key(),TOSS_SECRET_KEY:'test_sk_'+key(),
   TOSS_WEBHOOK_SECRET:key(),TOSS_WEBHOOK_KEY_ENCODING:'hex'};
}
function card(e){
 return {orderId:'ST_'+randomUUID(),paymentKey:randomUUID(),status:'DONE',totalAmount:15000,balanceAmount:15000,
   approvedAt:new Date().toISOString(),currency:'KRW',mId:e.TOSS_MID};
}

test('TEST requires a reviewed release. Flags, a substituted transport and fabricated capabilities do not grant trading',()=>{
 const e=staging(),c=config(e);
 assert.deepEqual(paymentGateway(db,c,e),{mode:'OFF'});
 assert.deepEqual(paymentGateway(db,c,e,()=>assert.fail()),{mode:'OFF'});
 assert(!trading('staging',{mode:'TEST'}));
 const fixture=paymentGateway(db,{...c,target:null},e,()=>assert.fail());
 assert.equal(fixture.mode,'TEST');
 assert(!trading('staging',fixture));
 assert(!trading('production',fixture));
 const local={mode:'test',selected:{PAYMENT:'mock'}};
 for(const name of ['TOSS_MID','TOSS_CLIENT_KEY','TOSS_SECRET_KEY','TOSS_WEBHOOK_SECRET','TOSS_WEBHOOK_SECRET_PREVIOUS']){
   assert.equal(paymentGateway(db,local,{PAYMENT_MODE:'MOCK',PAYMENT_ENABLED:'true',[name]:key()}).mode,'OFF');
 }
});

test('Merchant webhook uses the reviewed key representation and exact signed bytes. No fallback or transmission-ID deduplication',()=>{
 const e={...staging(),TOSS_WEBHOOK_SECRET_PREVIOUS:key()},data=card(e);
 const now=new Date().toISOString(),event={eventType:'PAYMENT_STATUS_CHANGED',data};
 const raw=Buffer.from(JSON.stringify(event,null,2));
 const signed=(bytes,secret,encoding,time=now)=>'v1:'+createHmac('sha256',Buffer.from(secret,encoding))
   .update(bytes).update(':'+time).digest('base64');
 const headers=(signature,time=now)=>({
   'tosspayments-webhook-transmission-time':time,
   'tosspayments-webhook-transmission-id':'dispatch/'+randomUUID()+':1',
   'tosspayments-webhook-signature':signature
 });
 for(const encoding of ['hex','utf8']){
   const verify=verifier({...e,TOSS_WEBHOOK_KEY_ENCODING:encoding},true);
   const valid=signed(raw,e.TOSS_WEBHOOK_SECRET,encoding);
   const prior=signed(raw,e.TOSS_WEBHOOK_SECRET_PREVIOUS,encoding);
   const wrong=signed(raw,e.TOSS_WEBHOOK_SECRET,encoding==='hex'?'utf8':'hex');
   const result=verify(raw,headers(valid),now);
   assert.equal(result.number,data.orderId);
   assert.equal(verify(raw,headers(prior),now).digest,result.digest);
   assert.equal(verify(raw,headers(wrong+', '+valid),now).digest,result.digest);
   assert.equal(verify(raw,headers(wrong),now),null);
   assert.equal(verify(Buffer.from(JSON.stringify(event)),headers(valid),now),null);
   assert.equal(verify(raw,headers(valid),new Date(Date.parse(now)+300001).toISOString()),null);
   for(const patch of [{currency:'USD'},{currency:undefined},{mId:'other'}]){
     const body=Buffer.from(JSON.stringify({...event,data:{...data,...patch}}));
     assert.equal(verify(body,headers(signed(body,e.TOSS_WEBHOOK_SECRET,encoding)),now),null);
   }
 }
 for(const patch of [{TOSS_WEBHOOK_KEY_ENCODING:undefined},{TOSS_WEBHOOK_KEY_ENCODING:'auto'},
   {TOSS_WEBHOOK_SECRET:randomUUID()},{TOSS_WEBHOOK_SECRET_PREVIOUS:e.TOSS_WEBHOOK_SECRET.toUpperCase()},
   {TOSS_WEBHOOK_SECRET:e.SESSION_SECRET}])assert(!webhookConfig({...e,...patch},true));
});

// Only this isolated module instance sees a fictional approved review. The
// installed release stays untouched. Fetch is replaced before loading it.
async function reviewedFixture(){
 const url=new URL('../server/commerce/gateway.mjs?synthetic-review',import.meta.url);
 const fixture='export const paymentApproved=()=>false, stagingPaymentApproved=(c,e)=>c.origin==="https://merchant.invalid"&&e.TOSS_MID==="unit-shop"';
 const hooks=registerHooks({resolve(specifier,context,next){
    if(context.parentURL===url.href&&specifier==='../activation.mjs')
      return {url:'data:text/javascript,'+encodeURIComponent(fixture),shortCircuit:true};
    return next(specifier,context);
 }});
 try{return await import(url.href)}finally{hooks.deregister()}
}
test('Isolated staged CARD checkout, authoritative response checks, lookup, partial refund and lost response without external traffic',async t=>{
 const e=staging(),c=config(e),data=card(e),calls=[];
 const order={mode:'TEST',number:data.orderId,buyer:randomUUID(),total:data.totalAmount};
 const payment={payment_key:data.paymentKey,operation:randomUUID()};
 let result=data;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
   calls.push({url,options});
   if(!result)throw Error('lost response');
   return Response.json(result);
 });
 const sandbox=await reviewedFixture();
 const gateway=sandbox.paymentGateway(db,c,e);
 assert(sandbox.trading('staging',gateway));
 assert(!sandbox.trading('production',gateway));
 assert(!sandbox.trading('staging',{...gateway}));
 for(const patch of [{TOSS_MID:'other'},{SESSION_SECRET:''},{PAYMENT_MODE:'PRODUCTION'},{PAYMENT_TEST_APPROVED:'false'},
   {TOSS_WEBHOOK_KEY_ENCODING:''},{TOSS_CLIENT_KEY:'live_ck_'+key()},{TOSS_SECRET_KEY:'live_sk_'+key()}])
   assert.equal(sandbox.paymentGateway(db,c,{...e,...patch}).mode,'OFF');
 for(const patch of [{journey:{}},{ssl:'disable'},{mode:'production'},{hosted:false}])
   assert.equal(sandbox.paymentGateway(db,{...c,...patch},e).mode,'OFF');
 const checkout=gateway.prepareCheckout(order);
 assert.equal(checkout.successUrl,c.origin+'/checkout/success');
 assert.equal(checkout.failUrl,c.origin+'/checkout/fail');
 assert.equal(checkout.clientKey,e.TOSS_CLIENT_KEY);
 for(const secret of [e.TOSS_SECRET_KEY,e.TOSS_WEBHOOK_SECRET,e.SESSION_SECRET,order.buyer])assert(!JSON.stringify(checkout).includes(secret));
 c.origin='https://different.invalid';
 e.TOSS_CLIENT_KEY='live_ck_'+key();
 e.TOSS_SECRET_KEY='live_sk_'+key();
 e.TOSS_MID='other';
 assert.deepEqual(gateway.prepareCheckout(order),checkout);
 assert.equal((await gateway.confirmPayment({...order,mode:'MOCK'},payment)).state,'unknown');
 assert.equal((await gateway.cancelPayment(order,payment,{id:randomUUID(),amount:0})).state,'unknown');
 assert.equal(calls.length,0);
 assert.equal((await gateway.confirmPayment(order,payment)).state,'approved');
 assert.equal(calls[0].url,'https://api.tosspayments.com/v1/payments/confirm');
 assert.equal(calls[0].options.redirect,'error');
 assert.equal(calls[0].options.headers['Idempotency-Key'],payment.operation);
 assert.equal((await gateway.lookupPayment(order)).state,'approved');
 for(const patch of [{mId:'other'},{currency:'USD'},{orderId:'other'},{paymentKey:randomUUID()},{totalAmount:20000},
   {balanceAmount:3000},{approvedAt:null},{cancels:[{cancelStatus:'DONE'}]}]){
   result={...data,...patch};
   assert.equal((await gateway.confirmPayment(order,payment)).state,'unknown');
 }
 const refund={amount:2000,id:randomUUID()};
 result={...data,status:'PARTIAL_CANCELED',balanceAmount:data.totalAmount-refund.amount,
   cancels:[{cancelStatus:'DONE',cancelAmount:refund.amount,canceledAt:data.approvedAt,transactionKey:randomUUID()}]};
 assert.equal((await gateway.cancelPayment(order,payment,refund)).state,'partial');
 assert.equal(calls.at(-1).options.headers['Idempotency-Key'],refund.id);
 result.cancels[0].cancelStatus='IN_PROGRESS';
 assert.equal((await gateway.lookupPayment(order)).state,'unknown');
 result=null;
 assert.equal((await gateway.reconcilePayment(order)).state,'unknown');
});
