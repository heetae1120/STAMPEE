import {createHash} from 'node:crypto';
import {one} from '../records.mjs';
import {oneRow} from '../auth/security.mjs';

const sha=data=>createHash('sha256').update(data).digest('hex');
function webhook(b){
 // A payment-status notification is only a hint. Authentication of the financial fact is a server lookup.
 const d=b.data;
 if(b.eventType!=='PAYMENT_STATUS_CHANGED'||typeof d?.orderId!=='string'||!/^ST_[a-f0-9-]{36}$/.test(d.orderId)
  ||typeof d.paymentKey!=='string'||!validKey(d.paymentKey)||typeof d.status!=='string'||d.status.length>40)return null;
 return {number:d.orderId,key:d.paymentKey,digest:sha(JSON.stringify([b.eventType,d.orderId,d.paymentKey,d.status,d.balanceAmount,d.lastTransactionKey]))};
}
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
export function mockGateway(db){
 const lookupPayment=async o=>simulated(await oneRow(db,'SELECT * FROM simulated_pg WHERE number=$1',[o.number]));
 return {mode:'MOCK',verifyWebhook:webhook,normalizePaymentStatus:normalize,lookupPayment,reconcilePayment:lookupPayment,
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
 if(c.mode==='test'&&!c.hosted&&e.PAYMENT_MODE==='MOCK'&&c.selected.PAYMENT==='mock'&&!e.TOSS_SECRET_KEY&&!e.TOSS_CLIENT_KEY)return mockGateway(db);
 if(c.mode!=='staging'||!c.hosted||c.selected.PAYMENT!=='toss'||e.PAYMENT_MODE!=='TEST'||e.PAYMENT_TEST_APPROVED!=='true'
   ||!e.TOSS_CLIENT_KEY?.startsWith('test_ck_')||!e.TOSS_SECRET_KEY?.startsWith('test_sk_')||!c.origin.startsWith('https://'))return off;
 const call=async(path,body,operation)=>{
  try{
   const response=await transport('https://api.tosspayments.com/v1/payments'+path,{
    method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Basic '+Buffer.from(e.TOSS_SECRET_KEY+':').toString('base64'),'Content-Type':'application/json',
     ...(operation?{'Idempotency-Key':operation}:{})},body:body?JSON.stringify(body):undefined});
   if(!response.ok)return {state:'unknown'};
   const data=await response.json();
   return data.currency==='KRW'?normalize(data):{state:'unknown'};
  }catch{return {state:'unknown'}}
 };
 const lookupPayment=o=>call('/orders/'+encodeURIComponent(o.number));
 return {mode:'TEST',lookupPayment,reconcilePayment:lookupPayment,normalizePaymentStatus:normalize,verifyWebhook:webhook,
  prepareCheckout:o=>({mode:'TEST',clientKey:e.TOSS_CLIENT_KEY,orderId:o.number,amount:o.total,
   successUrl:c.origin+'/checkout/success',failUrl:c.origin+'/checkout/fail'}),
  confirmPayment:(o,p)=>call('/confirm',{orderId:o.number,paymentKey:p.payment_key,amount:o.total},p.operation),
  cancelPayment:(o,p,r)=>call('/'+encodeURIComponent(p.payment_key)+'/cancel',{cancelAmount:r.amount,cancelReason:'서비스 취소 승인'},r.id)};
}
