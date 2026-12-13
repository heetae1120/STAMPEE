import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import {paymentGateway} from '../server/commerce/gateway.mjs';
import {setup,approve,prepare,shop} from './helpers/commerce.mjs';
import {commerceTick} from '../server/commerce/tick.mjs';

const current=randomUUID(),previous=randomUUID();
const settings={PAYMENT_ENABLED:'true',PAYMENT_TEST_APPROVED:'true',PAYMENT_MODE:'TEST',
 TOSS_MID:'local-shop',TOSS_CLIENT_KEY:'test_ck_stub',TOSS_SECRET_KEY:'test_sk_stub',
 TOSS_WEBHOOK_SECRET:current,TOSS_WEBHOOK_SECRET_PREVIOUS:previous};
const stage={hosted:true,mode:'staging',origin:'https://merchant.invalid',selected:{PAYMENT:'toss'}};
const gateway=(e=settings,send=()=>assert.fail('network disabled'))=>paymentGateway({native:true},stage,e,send);
const at=new Date().toISOString();
const fixture={eventType:'PAYMENT_STATUS_CHANGED',data:{mId:settings.TOSS_MID,status:'DONE',orderId:'ST_'+randomUUID(),paymentKey:randomUUID(),totalAmount:50,balanceAmount:50}};
const raw=Buffer.from(JSON.stringify(fixture,null,2));
const sig='tosspayments-webhook-signature';
function signed(body,key=current,time=at){
 const value=createHmac('sha256',key).update(body).update(':'+time).digest('base64');
 return {[sig]:'v1:'+value,'tosspayments-webhook-transmission-time':time,
   'tosspayments-webhook-transmission-id':randomUUID(),'tosspayments-webhook-transmission-retried-count':'0'};
}
test('Toss local HMAC fixture rejects unsigned parsed objects and stale, modified, ambiguous or unbound bytes',()=>{
 const g=gateway();
 assert.equal(g.verifyWebhook(fixture),null);
 const verify=(b,h)=>g.verifyWebhook(b,h,at);
 const valid=signed(raw);
 assert(verify(raw,valid));assert(verify(raw,signed(raw,previous)));
 assert(verify(raw,{...valid,[sig]:signed(raw,randomUUID())[sig]+', '+valid[sig]}));
 for(const h of [{},signed(raw,randomUUID()),{...valid,[sig]:'v1:@@@@'},{...valid,[sig]:valid[sig]+'abc'},
  signed(raw,current,'invalid'),...[301,-301].map(d=>signed(raw,current,new Date(Date.parse(at)+d*1000).toISOString()))])
    assert.equal(verify(raw,h),null);
 assert.equal(verify(Buffer.from(JSON.stringify(fixture)),valid),null);
 const wrong=Buffer.from(JSON.stringify({...fixture,data:{...fixture.data,mId:'other'}}));
 assert.equal(verify(wrong,signed(wrong)),null);
 for(const key of ['',settings.TOSS_SECRET_KEY])assert.equal(gateway({...settings,TOSS_WEBHOOK_SECRET:key}).mode,'OFF');
 assert.equal(paymentGateway({native:true},stage,settings).mode,'OFF');
 const withId=id=>{const body=Buffer.from(JSON.stringify({...fixture,eventId:id}));return verify(body,signed(body)).digest};
 const id=randomUUID();
 assert.equal(withId(id),withId(id));assert.notEqual(withId(id),withId(randomUUID()));
 assert.equal(verify(raw,valid).digest,verify(raw,signed(raw)).digest);
});
test('HTTP webhook verifies raw bytes before storage, acknowledges before lookup and deduplicates retries',async t=>{
 const ctx=await setup(t),{db,runtime,request:r,clock}=ctx;
 const {payment,path}=await prepare(ctx,await approve(ctx));
 const original=runtime.gateway,lookup=original.reconcilePayment;
 const secure=gateway();
 let calls=0;
 runtime.gateway={...original,verifyWebhook:secure.verifyWebhook,reconcilePayment:o=>{calls++;if(calls===1)throw Error('offline');return lookup(o)}};
 const time=clock.now.toISOString();
 const send=async (patch={},options={})=>{
   const body=JSON.stringify({eventType:fixture.eventType,data:{...fixture.data,...payment,totalAmount:payment.amount,balanceAmount:payment.amount,...patch}},null,2);
   const headers=options.missing?{}:signed(body,current,time);
   const res=await fetch(ctx.origin+'/api/v1/payments/webhook',{method:'POST',body:options.tamper?body+' ':body,
     headers:{'content-type':'application/json',...headers}});
   return res.status;
 };
 const count=async()=> (await db.query('SELECT * FROM pg_inbox')).rowCount;
 assert.equal(await send({},{missing:true}),400);assert.equal(await send({},{tamper:true}),400);
 assert.equal(await send({mId:'other'}),400);assert.equal(await count(),0);
 assert.equal(await send(),200);assert.equal(await send(),200);
 assert.equal(calls,0);assert.equal(await count(),1);
 const tick=()=>commerceTick(db,runtime.gateway,'test',time);
 await tick();assert.equal(calls,1);
 assert.equal((await r('brand',path)).entitlement,null);
 await r('brand',shop+'confirm',payment);
 for(const data of [{paymentKey:randomUUID()},{status:'PARTIAL_CANCELED',totalAmount:1}])assert.equal(await send(data),200);
 await tick();assert.equal(calls,1);
 await db.exec("UPDATE pg_inbox SET retry_at=now() WHERE state='waiting'");
 await tick();assert.equal(calls,2);
 assert.equal(await send({status:'CANCELED'}),200);await tick();
 assert.equal((await r('brand',path)).state,'paid');
 assert.equal((await db.query('SELECT * FROM sale_rights')).rowCount,1);
 assert.equal((await db.query("SELECT * FROM pg_inbox WHERE state='done'")).rowCount,2);
});
test('Toss test transport enforces store, amount, transaction, idempotency and timeout without a network',async()=>{
 const data={...fixture.data,currency:'KRW'}, calls=[];
 const g=gateway(settings,async(url,req)=>{calls.push({url,req});return Response.json(data)});
 const o={number:data.orderId,total:data.totalAmount},p={operation:randomUUID(),payment_key:data.paymentKey};
 for(let i=0;i<2;i++)assert.equal((await g.confirmPayment(o,p)).state,'approved');
 await g.lookupByPaymentKey(p.payment_key);
 assert.equal(calls[0].req.headers['Idempotency-Key'],calls[1].req.headers['Idempotency-Key']);
 assert.equal(calls[2].url,'https://api.tosspayments.com/v1/payments/'+p.payment_key);
 for(const bad of [{mId:'other'},{currency:'USD'},{totalAmount:51},{paymentKey:'different'},{orderId:'other'}]){
  const isolated=gateway(settings,async()=>Response.json({...data,...bad}));
  assert.equal((await isolated.confirmPayment(o,p)).state,'unknown');
 }
 for(const response of [async()=>{throw new Error('timeout')},async()=>new Response(null,{status:503})])
   assert.equal((await gateway(settings,response).confirmPayment(o,p)).state,'unknown');
});
