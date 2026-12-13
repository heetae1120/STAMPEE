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
export function paymentGateway(db,c,e=process.env,transport=fetch){
 const off={mode:'OFF'};
 if(!c||!db.native||e.PAYMENT_ENABLED!=='true')return off;
 if(c.mode==='test'&&!c.hosted&&e.PAYMENT_MODE==='MOCK'&&c.selected.PAYMENT==='mock'&&!e.TOSS_SECRET_KEY&&!e.TOSS_CLIENT_KEY)return mockGateway(db,e);
 if(c.mode!=='staging'||!c.hosted||c.selected.PAYMENT!=='toss'||e.PAYMENT_MODE!=='TEST'||e.PAYMENT_TEST_APPROVED!=='true'
   ||!e.TOSS_CLIENT_KEY?.startsWith('test_ck_')||!e.TOSS_SECRET_KEY?.startsWith('test_sk_')||!c.origin.startsWith('https://'))return off;
 // Live traffic remains disabled. Staging transport requires complete merchant binding.
 if(!webhookConfig(e)||transport===fetch)return off; // External contract review pending. Offline transport only.
 const call=async(path,body,operation,order,key)=>{
  try{
   const response=await transport('https://api.tosspayments.com/v1/payments'+path,{
    method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Basic '+Buffer.from(e.TOSS_SECRET_KEY+':').toString('base64'),'Content-Type':'application/json',
     ...(operation?{'Idempotency-Key':operation}:{})},body:body?JSON.stringify(body):undefined});
   if(!response.ok)return {state:'unknown'};
   const data=await response.json();
   if(data.currency!=='KRW'||(e.TOSS_MID&&data.mId!==e.TOSS_MID)||
      (order&&(data.orderId!==order.number||data.totalAmount!==order.total))||
      (key&&data.paymentKey!==key))return {state:'unknown'};
   return normalize(data);
  }catch{return {state:'unknown'}}
 };
 const lookupPayment=o=>call('/orders/'+encodeURIComponent(o.number),null,null,o);
 const lookupByPaymentKey=key=>validKey(key)?call('/'+encodeURIComponent(key),null,null,null,key):Promise.resolve({state:'unknown'});
 return {mode:'TEST',lookupPayment,reconcilePayment:lookupPayment,normalizePaymentStatus:normalize,verifyWebhook:verifier(e),lookupByPaymentKey,
  prepareCheckout:o=>({mode:'TEST',clientKey:e.TOSS_CLIENT_KEY,orderId:o.number,amount:o.total,
   successUrl:c.origin+'/checkout/success',failUrl:c.origin+'/checkout/fail'}),
  confirmPayment:(o,p)=>call('/confirm',{orderId:o.number,paymentKey:p.payment_key,amount:o.total},p.operation,o,p.payment_key),
  cancelPayment:(o,p,r)=>call('/'+encodeURIComponent(p.payment_key)+'/cancel',{cancelAmount:r.amount,cancelReason:'서비스 취소 승인'},r.id,o,p.payment_key)};
}
