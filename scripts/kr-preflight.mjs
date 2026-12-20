// Offline only. This profile preserves the existing private owner test on Render.
import {config,requirements} from '../server/config.mjs';
import {ownerTrialEnabled} from '../server/auth/kakao-owner.mjs';
import {authorized,trialRecipient} from '../server/activation.mjs';
export function preflight(e){
 const missing=[...requirements.AUTH,...requirements.EMAIL,'APP_BASE_URL','DATABASE_URL','RESEND_WEBHOOK_SECRET',
   'AUTH_TEST_RECIPIENTS','RESEND_ACCOUNT_EMAIL','KAKAO_CLIENT_ID','KAKAO_CLIENT_SECRET'].filter(k=>!e[k]?.trim());
 const conflicts=[];
 for(const [k,v] of Object.entries({APP_ENV:'staging',DATABASE_SCHEMA:'stampy',AUTH_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',
    AUTH_SEND_ENABLED:'true',PAYMENT_ENABLED:'false',PUBLIC_SIGNUP_ENABLED:'false',KAKAO_ADMIN_TEST:'true',
    KAKAO_OWNER_SIGNUP:'true',KAKAO_TRIAL_CAMPAIGNS:'true'}))if(e[k]!==v)conflicts.push(k);
 for(const k of ['PRIVATE_BETA_ENABLED','TRANSACTION_SEND_ENABLED','PAYMENT_TEST_APPROVED','PAYMENT_PROVIDER','PAYMENT_MODE',
    'SEARCH_INDEXING','APPROVE_OWNER_INVITE','ADMIN_INVITE_EMAIL','STAMPY_JOURNEY','TOSS_SECRET_KEY','TOSS_CLIENT_KEY']){
   const safe={PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',SEARCH_INDEXING:'disabled',
     PRIVATE_BETA_ENABLED:'false',TRANSACTION_SEND_ENABLED:'false',PAYMENT_TEST_APPROVED:'false'};
   if(e[k]&&e[k]!==safe[k])conflicts.push(k);
 }
 const keys=[e.SESSION_SECRET,e.ENCRYPTION_KEY];
 if(!keys.every(k=>/^[a-f0-9]{64}$/i.test(k??''))||new Set(keys.map(k=>k?.toLowerCase())).size!==2)conflicts.push('SESSION_SECRET / ENCRYPTION_KEY');
 if(!e.RESEND_WEBHOOK_SECRET?.startsWith('whsec_')||!/^re_\S+$/.test(e.RESEND_API_KEY??''))conflicts.push('RESEND');
 if(e.SUPABASE_SERVER_SECRET_KEY===e.SUPABASE_PUBLISHABLE_KEY)conflicts.push('Supabase key separation');
 try{
   const c=config(e);
   if(!ownerTrialEnabled(c,e)||!authorized(c,'email')||!trialRecipient(c,e,e.RESEND_ACCOUNT_EMAIL))conflicts.push('private target');
 }catch{conflicts.push('server config')}
 return {result:missing.length||conflicts.length?'BLOCKED':'CONFIGURED_ONLY',missing,conflicts,
   database:'NOT RUN',delivery:'NOT RUN',deployment:'NOT RUN'};
}
if(import.meta.main){
 const result=preflight(process.env);
 console.log(JSON.stringify(result));if(result.result==='BLOCKED')process.exitCode=1;
}
