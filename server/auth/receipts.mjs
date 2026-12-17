import {createHash} from 'node:crypto';
import {Webhook} from 'svix';
import {requireThat} from '../validation.mjs';

export const reference=id=>createHash('sha256').update(id).digest('hex');

// Verify the exact raw body. Never pass through a recipient list, headers,
// subject, link, bounce diagnostics or the signed request to logs or the DB.
export async function receiveMail(db,secret,body,headers){
  requireThat(secret?.startsWith('whsec_'), '수신 설정을 확인하세요.',503,'MAIL_OFF');
  const id=headers['svix-id'];
  let event;
  try{
    new Webhook(secret).verify(body,{'svix-id':id,
      'svix-timestamp':headers['svix-timestamp'],'svix-signature':headers['svix-signature']});
    event=JSON.parse(body.toString('utf8'));
  }catch{
    requireThat(false,'유효하지 않은 발송 알림입니다.',401,'SIGNATURE');
  }
  const match=/^email\.(delivered|bounced|failed|delivery_delayed|complained)$/.exec(event?.type);
  if(!match)return {ok:true};
  const providerId=event.data?.email_id;
  requireThat(typeof providerId==='string'&&providerId.length>0&&providerId.length<128,'발송 번호를 확인하세요.',422);
  // Return a retryable response if the callback reached us before the send
  // response. A duplicate callback, including one with a new ID, is harmless.
  const {rows}=await db.query(`WITH attempt AS (
    SELECT id FROM delivery_attempts WHERE provider_ref=$1 AND state='accepted' AND template<>'payment'
  ), logged AS (
    INSERT INTO auth_mail_results(event_digest,delivery_id,outcome)
      SELECT $2,id,$3 FROM attempt ON CONFLICT DO NOTHING
  ) SELECT 1 FROM attempt`,[reference(providerId),reference(id),match[1]]);
  requireThat(rows.length,'발송 상태 확인 중입니다.',503,'MAIL_PENDING');
  return {ok:true};
}
