// One owner-requested receipt check, entirely separate from member enrollment.
// No public send endpoint, no recipient selection, and no change to normal mail.
import {randomBytes} from 'node:crypto';
import {authorized} from '../activation.mjs';
import {reference} from './receipts.mjs';
import {authMessage} from './mail.mjs';

const run='23ac2ed7-50da-4542-a5e0-b5a2987ae632';
const inbox='83d7ceb56e7d58808de3365f876798f53c1dc865286ba25517dc24f1ec7e227a';
const purpose='stampee-mail-receipt';
const origin='https://stampy-staging.onrender.com';
const sender='auth@stampee.co.kr';
const digest=token=>reference(purpose+':'+run+':'+token);

export function probeSite(c,e){
  return c?.hosted&&c.mode==='staging'&&!c.publicSocial&&!c.privateBeta&&c.origin===origin&&
    e.RENDER==='true'&&e.RENDER_SERVICE_TYPE==='web'&&e.RENDER_EXTERNAL_URL===origin&&
    e.PUBLIC_SIGNUP_ENABLED==='false'&&e.PAYMENT_ENABLED==='false'&&e.PAYMENT_MODE==='OFF'&&
    authorized(c,'email')&&!authorized(c,'signup');
}

export function approvedProbe(e,now){
  const left=Number(e.STAMPEE_MAIL_CHECK_UNTIL)-now;
  return left>0&&left<=10*60*1000&&e.AUTH_SEND_ENABLED==='true'&&
    /^[a-f0-9]{40}$/.test(e.STAMPEE_MAIL_CHECK_SHA||'')&&e.RENDER_GIT_COMMIT===e.STAMPEE_MAIL_CHECK_SHA&&
    e.IS_PULL_REQUEST!=='true'&&e.STAMPEE_MAIL_FROM===sender&&
    reference(e.STAMPEE_MAIL_CHECK_TO||'')===inbox&&!!e.RESEND_API_KEY&&!!e.RESEND_WEBHOOK_SECRET;
}

// Claim a fixed delivery once before handing it off. A cold start, duplicate
// deploy or ambiguous provider response can never schedule a second message.
export async function runReceipt(db,send){
  const token=randomBytes(32).toString('hex');
  const claimed=await db.transaction(async tx=>{
    const result=await tx.query(`INSERT INTO delivery_attempts(id,template,state)
      VALUES($1,'verify','sending') ON CONFLICT(id) DO NOTHING`,[run]);
    if(!result.rowCount)return false;
    await tx.query(`INSERT INTO auth_links(digest,purpose,recipient,extra,expires_at)
      VALUES($1,$2,$3,$4,now()+interval '30 minutes')`,[digest(token),purpose,inbox,{run}]);
    return true;
  });
  if(!claimed)return 'already_claimed';
  const message=authMessage('receipt',origin+'/mail-check#verify='+token);
  let state='unknown',ref=null,reason='';
  try{
    const response=await send(message,run);
    if(response.ok){
      const {id}=await response.json();
      if(typeof id==='string'&&id.length&&id.length<128){state='accepted';ref=reference(id)}
    }else{
      if(response.status>=400&&response.status<500&&response.status!==408)state='failed';
      reason='_http_'+Number(response.status);
      await response.body?.cancel();
    }
  }catch{ /* Never log the request, response, address or token. */ }
  await db.query(`UPDATE delivery_attempts SET state=$2,provider_ref=$3,updated_at=now()
    WHERE id=$1 AND state='sending'`,[run,state,ref]);
  return state+reason;
}

export async function mailProbe(db,c,e){
  if(!probeSite(c,e)||!approvedProbe(e,Date.now()))return 'off';
  const to=e.STAMPEE_MAIL_CHECK_TO;
  return runReceipt(db,(message,id)=>fetch('https://api.resend.com/emails',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+e.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':id},
    body:JSON.stringify({from:'STAMPEE <'+sender+'>',to:[to],reply_to:to,...message})
  }));
}

export async function confirmReceipt(db,token){
  if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))return false;
  const result=await db.query(`UPDATE auth_links SET extra=extra||jsonb_build_object('confirmed',true)
    WHERE digest=$1 AND purpose=$2 AND recipient=$3 AND account_id IS NULL
    AND extra->>'run'=$4 AND NOT (extra ? 'confirmed') AND expires_at>now()`,
    [digest(token),purpose,inbox,run]);
  return result.rowCount===1;
}
