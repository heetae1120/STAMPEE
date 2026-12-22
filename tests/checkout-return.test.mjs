import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {forget,preparePayment,remember,takeReturn} from '../app/commerce/checkout.ts';

const origin='https://shop.invalid';
const order={id:randomUUID(),number:'ST_'+randomUUID(),total:33000,mode:'TEST'};
const gateway={mode:'TEST',orderId:order.number,amount:order.total,customerKey:randomUUID(),
 clientKey:'test_ck_'+randomUUID(),successUrl:origin+'/checkout/success',failUrl:origin+'/checkout/fail'};
const params={orderId:order.number,amount:String(order.total),paymentKey:randomUUID()};
function newTab(){
 const m=new Map();
 return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),contents:()=>[...m.values()].join('')};
}

test('Toss card checkout uses one exact server order, HTTPS redirect pair, amount and key environment',()=>{
 const {request}=preparePayment(order,gateway,origin);
 assert.equal(request.orderId,order.number);
 assert.equal(request.method,'CARD');
 assert.deepEqual(request.amount,{currency:'KRW',value:order.total});
 for(const override of [{mode:'MOCK'},{mode:'OFF'},{mode:'PRODUCTION'},{clientKey:'live_ck_'+randomUUID()},
    {customerKey:null},{orderId:'ST_'+randomUUID()},{amount:0},{amount:order.total+1},
    {successUrl:origin+'/checkout/success?next=elsewhere'},{failUrl:origin+'.invalid/checkout/fail'}])
   assert.equal(preparePayment(order,{...gateway,...override},origin),null);
 for(const amount of [NaN,-2,0,1.25,Number.MAX_SAFE_INTEGER+1])
   assert.equal(preparePayment({...order,total:amount},{...gateway,amount},origin),null);
});

test('Toss return rejects wrong, incomplete, repeated and non-canonical fields, never stores callback credentials',()=>{
 const tab=newTab(),{ref}=preparePayment(order,gateway,origin);
 const read=q=>takeReturn(tab,'/checkout/success',q);
 assert.equal(read(new URLSearchParams(params)),null);
 remember(tab,{...ref,...params,amount:order.total,clientKey:gateway.clientKey,customerKey:gateway.customerKey});
 for(const value of [gateway.customerKey,gateway.clientKey,params.paymentKey])assert(!tab.contents().includes(value));
 const reject=q=>{
   remember(tab,ref);
   assert.equal(read(q),null);
   assert.equal(tab.contents(),'');
 };
 for(const key of ['orderId','amount','paymentKey']){
   const q=new URLSearchParams(params);
   q.delete(key);reject(q);
   q.append(key,params[key]);q.append(key,params[key]);
   reject(q);
 }
 for(const override of [{amount:'3.3e4'},{amount:'+33000'},{amount:'33000.0'},{amount:'33001'},
    {orderId:'ST_'+randomUUID()},{paymentKey:''},{paymentKey:'a'.repeat(201)},{code:'FAIL'}])
   reject(new URLSearchParams({...params,...override}));
 remember(tab,ref);
 const success=new URLSearchParams(params);
 assert.deepEqual(read(success).confirmation,{...params,amount:order.total});
 assert.equal(tab.contents(),'');
 assert.equal(read(success),null);
});

test('cancellation without order id is recoverable and an old window cannot clear a newer order',()=>{
 const tab=newTab(),{ref}=preparePayment(order,gateway,origin);
 remember(tab,ref);
 forget(tab,{...ref,id:randomUUID()});
 const cancelled=takeReturn(tab,'/checkout/fail',new URLSearchParams({code:'PAY_PROCESS_CANCELED'}));
 assert.equal(cancelled.cancelled,true);assert.equal(cancelled.confirmation,null);
 assert.equal(cancelled.ref.id,order.id);assert.equal(tab.contents(),'');
 remember(tab,ref);forget(tab,ref);assert.equal(tab.contents(),'');
});
