import {createHmac,createHash,timingSafeEqual} from 'node:crypto';

// https://docs.tosspayments.com/reference/using-api/webhook-events
// A merchant binding must specify the HMAC key representation verified by
// the integration review. Never try a second encoding on invalid signatures.
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function securityKeys(env,merchant){
 const keys=[env.TOSS_WEBHOOK_SECRET,...(env.TOSS_WEBHOOK_SECRET_PREVIOUS?[env.TOSS_WEBHOOK_SECRET_PREVIOUS]:[])];
 if(typeof env.TOSS_MID!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(env.TOSS_MID)||
    keys.some(k=>typeof k!=='string'||k.length<16||k.length>512||k.trim()!==k||
     [env.TOSS_SECRET_KEY,env.TOSS_CLIENT_KEY,env.SESSION_SECRET].includes(k)))return null;
 const encoding=merchant?env.TOSS_WEBHOOK_KEY_ENCODING:'utf8';
 if(merchant&&(!['hex','utf8'].includes(encoding)||keys.some(k=>!/^[a-fA-F0-9]{64}$/.test(k))))return null;
 const bytes=keys.map(k=>Buffer.from(k,encoding));
 return bytes.length===2&&bytes[0].equals(bytes[1])?null:bytes;
}
export function webhookConfig(env,merchant=false){
 return securityKeys(env,merchant)!==null;
}
export function verifier(env,merchant=false){
 const mid=env.TOSS_MID;
 const keys=securityKeys(env,merchant);
 if(!keys)return ()=>null;
 return (bytes,headers={},now)=>{
   if(!Buffer.isBuffer(bytes)||bytes.length>65536||!headers)return null;
   const field=k=>headers['tosspayments-webhook-'+k];
   const time=field('transmission-time'),signatures=field('signature'),id=field('transmission-id'),retry=field('transmission-retried-count');
   if(typeof time!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(time)||
      !(Math.abs(Date.parse(now)-Date.parse(time))<=300000)||typeof id!=='string'||!id.trim()||id.length>1024||
      (retry!==undefined&&!/^\d{1,4}$/.test(retry))||typeof signatures!=='string'||signatures.length>1024)return null;
   const values=signatures.split(/,\s*/);
   if(values.length>8||values.some(v=>!/^v1:[a-zA-Z0-9+/]{43}=$/.test(v)))return null;
   let match=0;
   for(const key of keys){
     const expected=createHmac('sha256',key).update(bytes).update(':'+time).digest();
     for(const v of values){
       const candidate=Buffer.from(v.slice(3),'base64');
       if(candidate.length!==32||candidate.toString('base64')!==v.slice(3))return null;
       match|=Number(timingSafeEqual(candidate,expected));
     }
   }
   if(!match)return null;
   let event;
   try{event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{return null}
   const d=event?.data;
   if(event?.eventType!=='PAYMENT_STATUS_CHANGED'||d?.mId!==mid||
     typeof d.orderId!=='string'||!/^ST_[0-9a-f-]{36}$/.test(d.orderId)||
     typeof d.paymentKey!=='string'||!/^[A-Za-z0-9_-]{6,200}$/.test(d.paymentKey)||
     !['READY','IN_PROGRESS','WAITING_FOR_DEPOSIT','DONE','CANCELED','PARTIAL_CANCELED','ABORTED','EXPIRED'].includes(d.status)||
     !Number.isSafeInteger(d.totalAmount)||d.totalAmount<1||(merchant||d.currency!=null)&&d.currency!=='KRW')return null;
   if(event.eventId!=null&&(typeof event.eventId!=='string'||!event.eventId.trim()||event.eventId.length>1024))return null;
   // The transmission ID is opaque and changes on retry. PAYMENT_STATUS_CHANGED
   // may have no eventId, so fall back to the provider's transaction and state.
   const identity=event.eventId?[event.eventId]:[d.orderId,d.paymentKey,d.status,d.balanceAmount,d.lastTransactionKey];
   return {number:d.orderId,key:d.paymentKey,total:d.totalAmount,digest:hash([mid,event.eventType,...identity])};
 };
}
