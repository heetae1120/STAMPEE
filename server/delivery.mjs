import {reference} from './auth/receipts.mjs';
import {authMessage} from './auth/mail.mjs';
import {authorized,permittedRecipient} from './activation.mjs';
import {requireThat} from './validation.mjs';
import {supportEmail} from './support-contact.mjs';
const labels={verify:'이메일 인증',reset:'비밀번호 재설정',change:'이메일 변경',team:'조직 초대',admin:'운영자 초대',payment:'주문 상태 변경'};

export async function stageMail(tx,mail){
 const {rows:[row]}=await tx.query("INSERT INTO delivery_attempts(template,state) VALUES($1,'queued') RETURNING id",[mail.template]);
 mail.deliveryId=row.id;
}

// Claim once after commit. An interrupted handoff needs operator review, never a blind resend.
export async function deliverMail(db,c,e,mail,localWrite,transport=fetch){
 const local=!c.hosted&&c.mode==='test'&&c.selected.EMAIL==='outbox';
 const subject=Object.hasOwn(labels,mail.template)&&labels[mail.template];
 const allowed=local||c.hosted&&(permittedRecipient(c,e,mail.to)||process.env.NODE_TEST_CONTEXT&&transport!==fetch&&c.mode==='staging')&&
    c.selected.EMAIL==='resend'&&e.AUTH_SEND_ENABLED==='true'&&e.RESEND_API_KEY&&e.EMAIL_FROM;
 requireThat(allowed&&subject&&(mail.template==='payment'?
   authorized(c,'transactions')&&mail.link===c.origin+'/business/orders':
   mail.link.startsWith(c.origin+'/confirm#'+mail.template+'=')&&/^[a-z0-9-]+$/.test(mail.link.split('#')[1]?.slice(mail.template.length+1))),'발송이 비활성 상태입니다.',503,'MAIL_OFF');
 const replyTo=local?undefined:supportEmail(e)||undefined;
 const claim=await db.query("UPDATE delivery_attempts SET state='sending',updated_at=now() WHERE id=$1 AND template=$2 AND state='queued' RETURNING id",[mail.deliveryId,mail.template]);
 if(!claim.rows.length)return;
 let state='unknown',ref=null;
 try{
   if(local){await localWrite();state='local'}
   else{
    const response=await transport('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer '+e.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':mail.deliveryId},
      body:JSON.stringify({from:e.EMAIL_FROM,to:[mail.to],reply_to:replyTo,...(mail.template==='payment'?
        {subject:'[STAMPEE] '+subject,text:'로그인 후 주문 상태를 확인해 주세요.\n'+mail.link}:
        authMessage(mail.template,mail.link,!!replyTo))})});
    if(response.ok){
      const {id}=await response.json();
      if(typeof id==='string'&&id.length>0){state='accepted';ref=reference(id)}
    }else if(response.status>=400&&response.status<500&&response.status!==408)state='failed';
   }
 }catch{state=local?'failed':'unknown'}
 await db.query('UPDATE delivery_attempts SET state=$2,provider_ref=$3,updated_at=now() WHERE id=$1',[mail.deliveryId,state,ref]);
 requireThat(['local','accepted'].includes(state),'메일 발송 결과를 확인하지 못했어요. 메일함 확인 후 1분 뒤 다시 요청해 주세요.',503,'DELIVERY');
}

// Deliberately no scheduled drain. Test payments and past held events never become real email.
export async function notifyBuyer(db,c,e,id,transport=fetch){
 const row=(await db.query(`SELECT a.id, m.email FROM delivery_attempts a JOIN sale_events s ON s.id=a.sale_event
    JOIN sale_orders o ON o.id=s.order_id JOIN members m ON m.account_id=o.buyer
    WHERE a.id=$1 AND a.state='queued' AND o.mode='PRODUCTION' AND m.status='ACTIVE' AND m.email IS NOT NULL`,[id])).rows[0];
 if(!row||c.mode!=='production'||!authorized(c,'email'))return;
 await deliverMail(db,c,e,{template:'payment',deliveryId:id,to:row.email,link:c.origin+'/business/orders'},null,transport);
}
