import {paymentGateway} from './commerce/gateway.mjs';
import {localStorage} from './storage.mjs';
import {log} from './security.mjs';

export const callbacks={
  kakao:'/api/v1/auth/callback/kakao',naver:'/api/v1/auth/callback/naver',
  success:'/checkout/success',fail:'/checkout/fail',webhook:'/api/v1/payments/webhook'
};
const blocked=async()=>{throw Error('PROVIDER_NOT_ENABLED')};
const contract=names=>Object.fromEntries(names.split(' ').map(name=>[name,blocked]));
const methods='prepareCheckout confirmPayment lookupPayment cancelPayment normalizePaymentStatus verifyWebhook reconcilePayment';
export const templates=['verify','reset','selected','due','changes','approved','redeemed','campaign','payment'];

export function adapters(c,root='.stampy-local/files'){
  const local=['development','test'].includes(c.mode)&&!c.hosted;
  const {selected:s}=c;
  const payment=contract(methods);
  if(local && s.PAYMENT==='mock'){
    for(const name of Object.keys(payment))payment[name]=async input=>({
      mock:true,operation:name,orderId:input?.orderId,status:'SIMULATED',verified:false
    });
  }
  const email=contract('send');
  if(local&&s.EMAIL==='outbox')email.send=async(tx,{template,accountId},dedupe)=>{
    if(!templates.includes(template)||!dedupe)throw Error('Invalid outbox request');
    await tx.query(`INSERT INTO email_outbox(dedupe_key,template,account_id) VALUES($1,$2,$3)
      ON CONFLICT DO NOTHING`,[dedupe,template,accountId]);
    return {mock:true,status:'mock_queued'};
  };
  return {payment:c.gateway?.mode&&c.gateway.mode!=='OFF'?c.gateway:payment,email,
    storage:local&&s.STORAGE==='local'?localStorage(root):contract('put get sign download remove'),
    auth:c.auth??{...contract('signIn beginOAuth callback linkAccount verifySession revokeSession logout'),
      providers:['email','kakao','naver'],authenticated:false},
    monitoring:{capture:()=>log('provider_error',c.mode)}
  };
}

// The HTTP port owns cookie writes and transaction boundaries. Provider credentials stay in the adapter closure.
export async function attachAuth(db,c,options){
  if(c.selected.AUTH!=='supabase')throw Error('Supabase configuration required');
  const {authentication}=await import('./auth/index.mjs');
  c.gateway=paymentGateway(db,c,options?.env);
  c.auth=await authentication(db,c,options);
  return adapters(c).auth;
}
