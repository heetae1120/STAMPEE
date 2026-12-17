import {createHmac} from 'node:crypto';
import {paymentApproved,stagingPaymentApproved} from '../activation.mjs';
import {verifier,webhookConfig} from './webhook.mjs';
import {one} from '../records.mjs';
import {oneRow} from '../auth/security.mjs';

export const validKey=k=>typeof k==='string'&&/^[A-Za-z0-9_-]{6,200}$/.test(k);
export function normalize(data){
 const state={DONE:'approved',CANCELED:'cancelled',PARTIAL_CANCELED:'partial',ABORTED:'failed',EXPIRED:'failed'}[data?.status]??'unknown';
 let receipt=null;
 try{
  const u=new URL(data.receipt.url);
  if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['dashboard.tosspayments.com','receipt.tosspayments.com'].includes(u.hostname))receipt=u.href;
 }catch{}
 return {state,number:data?.orderId,key:data?.paymentKey,total:data?.totalAmount,balance:data?.balanceAmount,
  approvedAt:data?.approvedAt,receipt,cancellations:(data?.cancels??[]).map(x=>({amount:x.cancelAmount,at:x.canceledAt,ref:x.transactionKey}))};
}
function simulated(row){
 if(!row)return {state:'unknown'};
 const cancelled=row.cancellations.reduce((n,x)=>n+x.amount,0);
 return {number:row.number,key:row.payment_key,total:row.total,balance:row.total-cancelled,approvedAt:row.approved_at,
  state:cancelled===row.total?'cancelled':cancelled?'partial':'approved',cancellations:row.cancellations,receipt:null};
}
export function mockGateway(db,env={}){
 const lookupPayment=async o=>simulated(await oneRow(db,'SELECT * FROM simulated_pg WHERE number=$1',[o.number]));
 return {mode:'MOCK',verifyWebhook:verifier(env),normalizePaymentStatus:normalize,lookupPayment,reconcilePayment:lookupPayment,
  prepareCheckout:o=>({mode:'MOCK',amount:o.total,orderId:o.number,paymentKey:'mock_'+o.id}),
  async confirmPayment(o,p,now){
    await db.query(`INSERT INTO simulated_pg(number,payment_key,total,approved_at,operation) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(number) DO NOTHING`,[o.number,p.payment_key,o.total,now,p.operation]);
    return lookupPayment(o);
  },
  async cancelPayment(o,p,refund,now){
   return db.transaction(async tx=>{
    const row=await one(tx,'SELECT * FROM simulated_pg WHERE number=$1 AND payment_key=$2 FOR UPDATE',[o.number,p.payment_key]);
    if(row.cancellations.some(v=>v.ref===refund.id))return simulated(row);
    if(simulated(row).balance<refund.amount)return {state:'failed'};
    row.cancellations.push({ref:refund.id,amount:refund.amount,at:now});
    await tx.query('UPDATE simulated_pg SET cancellations=$2 WHERE number=$1',[o.number,JSON.stringify(row.cancellations)]);
    return simulated(row);
   });
  }};
}
const liveGateways=new WeakSet(),testGateways=new WeakSet();
export function trading(mode,gateway){
 return mode==='test'&&gateway?.mode==='MOCK'||mode==='staging'&&gateway?.mode==='TEST'&&testGateways.has(gateway)||
   mode==='production'&&gateway?.mode==='PRODUCTION'&&liveGateways.has(gateway);
}
function liveKeys(c,e){
 return c.mode==='production'&&c.hosted&&c.selected.PAYMENT==='toss'&&e.PAYMENT_MODE==='PRODUCTION'
   &&e.PAYMENT_ENABLED==='true'&&/^live_ck_[A-Za-z0-9_-]+$/.test(e.TOSS_CLIENT_KEY)&&/^live_sk_[A-Za-z0-9_-]+$/.test(e.TOSS_SECRET_KEY)
   &&typeof e.SESSION_SECRET==='string'&&e.SESSION_SECRET.length>=32&&e.SESSION_SECRET!==e.TOSS_SECRET_KEY
   &&/^https:\/\//.test(c.origin)&&new URL(c.origin).origin===c.origin&&/^[A-Za-z0-9_-]{1,64}$/.test(e.TOSS_MID??'');
}
// The fixture accepts a response function, never a network endpoint. It is
// deliberately absent from the live capability set, even within this process.
export function rehearseProduction(c,e,reply){
 if(!liveKeys(c,e)||!new URL(c.origin).hostname.endsWith('.invalid')||typeof reply!=='function'||reply===fetch)throw Error('Invalid rehearsal');
 return toss(c,e,'PRODUCTION',(url,init)=>reply({path:new URL(url).pathname,...init}));
}
export function paymentGateway(db,c,e=process.env,transport=fetch){
 const off={mode:'OFF'};
 if(!c||!db.native||e.PAYMENT_ENABLED!=='true')return off;
 if(c.mode==='test'&&!c.hosted&&e.PAYMENT_MODE==='MOCK'&&c.selected.PAYMENT==='mock'&&
    !e.TOSS_SECRET_KEY&&!e.TOSS_CLIENT_KEY&&!e.TOSS_MID&&!e.TOSS_WEBHOOK_SECRET&&!e.TOSS_WEBHOOK_SECRET_PREVIOUS)return mockGateway(db,e);
 if(c.mode==='production'){
   if(!paymentApproved(c)||!liveKeys(c,e)||transport!==fetch)return off;
   const gateway=Object.freeze(toss(c,{...e},'PRODUCTION',transport));
   liveGateways.add(gateway);
   return gateway;
 }
 if(c.mode!=='staging'||!c.hosted||c.selected.PAYMENT!=='toss'||e.PAYMENT_MODE!=='TEST'||e.PAYMENT_TEST_APPROVED!=='true'
   ||!/^test_ck_[A-Za-z0-9_-]+$/.test(e.TOSS_CLIENT_KEY)||!/^test_sk_[A-Za-z0-9_-]+$/.test(e.TOSS_SECRET_KEY)
   ||!URL.canParse(c.origin)||!c.origin.startsWith('https://')||new URL(c.origin).origin!==c.origin)return off;
 if(transport!==fetch){
   // Synthetic replies may exercise the protocol, but never grant an order
   // capability or target a configured merchant.
   if(typeof transport!=='function'||c.target||!/[.](?:test|invalid)$/.test(new URL(c.origin).hostname)||!webhookConfig(e))return off;
   return toss(c,e,'TEST',transport);
 }
 if(c.journey||c.ssl!=='verify-full'||c.selected.AUTH!=='supabase'||c.selected.STORAGE!=='supabase'||
    typeof e.SESSION_SECRET!=='string'||e.SESSION_SECRET.length<32||[e.TOSS_SECRET_KEY,e.TOSS_CLIENT_KEY].includes(e.SESSION_SECRET)||
    !webhookConfig(e,true)||!stagingPaymentApproved(c,e))return off;
 // Freeze the reviewed binding. Neither a browser flag, a replacement fetch
 // callback, nor a subsequently changed process.env may change the merchant.
 const gateway=Object.freeze(toss(c,e,'TEST',transport,true));
 testGateways.add(gateway);
 return gateway;
}
function toss({origin},e,mode,transport,merchant=false){
 const {TOSS_MID:mid,TOSS_CLIENT_KEY:clientKey,TOSS_SECRET_KEY:secret,SESSION_SECRET:session}=e;
 const customer=o=>o.buyer&&session?createHmac('sha256',session).update('toss/customer/'+mode+'/'+o.buyer).digest('hex').slice(0,48):null;
 const call=async(path,body,operation,order,key)=>{
  if(merchant&&((body&&(!validKey(key)||!operation))||(order&&
    (order.mode!=='TEST'||!/^ST_[a-f0-9-]{36}$/.test(order.number)||!Number.isSafeInteger(order.total)||order.total<=0))||
    (body&&path.endsWith('/cancel')&&(!Number.isSafeInteger(body.cancelAmount)||body.cancelAmount<=0||body.cancelAmount>order.total))))
    return {state:'unknown'};
  try{
   const response=await transport('https://api.tosspayments.com/v1/payments'+path,{
    method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Basic '+Buffer.from(secret+':').toString('base64'),'Content-Type':'application/json',
     ...(operation?{'Idempotency-Key':operation}:{})},body:body?JSON.stringify(body):undefined});
   if(!response.ok)return {state:'unknown'};
   const data=await response.json();
   if(!validKey(data.paymentKey)||!Number.isSafeInteger(data.totalAmount)||data.totalAmount<=0||
      !Number.isSafeInteger(data.balanceAmount)||data.balanceAmount<0||data.balanceAmount>data.totalAmount||
      data.currency!=='KRW'||data.mId!==mid||
      (order&&(data.orderId!==order.number||data.totalAmount!==order.total))||
      (key&&data.paymentKey!==key))return {state:'unknown'};
   if(merchant&&(!/^ST_[a-f0-9-]{36}$/.test(data.orderId)||
      (data.status==='DONE'&&(!Number.isFinite(Date.parse(data.approvedAt))||data.balanceAmount!==data.totalAmount||data.cancels?.length))||
      data.cancels?.some(item=>item.cancelStatus!=='DONE')))return {state:'unknown'};
   return normalize(data);
  }catch{return {state:'unknown'}}
 };
 const lookupPayment=o=>call('/orders/'+encodeURIComponent(o.number),null,null,o);
 const lookupByPaymentKey=key=>validKey(key)?call('/'+encodeURIComponent(key),null,null,null,key):Promise.resolve({state:'unknown'});
 return {mode,lookupPayment,reconcilePayment:lookupPayment,normalizePaymentStatus:normalize,verifyWebhook:mode==='TEST'?verifier(e,merchant):()=>null,lookupByPaymentKey,
  prepareCheckout:o=>({mode,customerKey:customer(o),clientKey,orderId:o.number,amount:o.total,
   successUrl:origin+'/checkout/success',failUrl:origin+'/checkout/fail'}),
  confirmPayment:(o,p)=>call('/confirm',{orderId:o.number,paymentKey:p.payment_key,amount:o.total},p.operation,o,p.payment_key),
  cancelPayment:(o,p,r)=>call('/'+encodeURIComponent(p.payment_key)+'/cancel',{cancelAmount:r.amount,cancelReason:'서비스 취소 승인'},r.id,o,p.payment_key)};
}
