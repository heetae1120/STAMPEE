import {notificationGroup} from '../app/data/notification-groups.ts';
import {authorized} from './activation.mjs';
import {randomUUID} from 'node:crypto';
import {supportEmail} from './support-contact.mjs';

// Never interpolate free-form messages, order numbers, names or filenames.
const topics={
  application_received:'체험 신청 접수',selected:'체험단 선정',excluded:'선정 결과',
  visit_status:'방문 일정 변경',experience_status:'체험 일정 변경',review_due:'리뷰 마감 안내',review_overdue:'리뷰 기한 안내',
  review_changes:'리뷰 보완 요청',review_approved:'리뷰 승인',review_rejected:'리뷰 검수 결과',
  stamps_awarded:'스탬프 적립',reward_requested:'리워드 교환 신청',reward_fulfilled:'리워드 지급',reward_cancelled:'리워드 취소',
  reward_rejected:'리워드 반려 및 환급',reward_used:'쿠폰 사용 확인',stamps_adjusted:'스탬프 보정',sticker_awarded:'스티커 수집',
  reviewer_reply:'문의 답변',inquiry:'브랜드 문의 답변',verification:'사업자 검수 결과',campaign:'캠페인 진행 안내',
  campaign_cancelled:'캠페인 취소',deadline:'모집 마감 안내',report:'결과 보고서 준비',operations:'운영 확인 요청',
  payment:'주문 상태 변경',approved:'결제 승인',unknown:'결제 확인 중',requested:'환불 요청 접수',refunded:'환불 완료'
};
export async function stageTransaction(tx,id,template,due=null){
  if(!tx.native||!Object.hasOwn(topics,template))return;
  const env=(await tx.query('SELECT mode FROM runtime_environment')).rows[0]?.mode;
  if(!['test','production','staging'].includes(env))return;
  const active=env==='test'||authorized({hosted:true,mode:env},'transactions');
  await tx.query(`INSERT INTO transaction_mail(notification_id,template,environment,state,due_at)
    SELECT n.id,$2,$3,$4,coalesce($5,now()) FROM notifications n JOIN members m USING(account_id)
    WHERE n.id=$1 AND m.verified_at IS NOT NULL AND m.status='ACTIVE' AND m.notifications
    ON CONFLICT DO NOTHING`,[id,template,env,active?'queued':'held',due]);
}

export function resend(c,e,transport=fetch){
  const fixture=transport!==fetch&&c.mode==='staging';
  if(!c.hosted||c.selected.EMAIL!=='resend'||!e.RESEND_API_KEY||!e.EMAIL_FROM||
    e.TRANSACTION_SEND_ENABLED!=='true'||(!fixture&&!(authorized(c,'email')&&authorized(c,'transactions'))))
    throw Error('Mail disabled');
  const replyTo=supportEmail(e)||undefined;
  return async({id,to,template})=>transport('https://api.resend.com/emails',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{Authorization:'Bearer '+e.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':id},
    body:JSON.stringify({from:e.EMAIL_FROM,to:[to],reply_to:replyTo,subject:'[STAMPEE] '+topics[template],
      text:topics[template]+' 관련 새 알림이 있습니다. 로그인 후 확인해 주세요.\n'+c.origin+'/login'})
  });
}
export function transactionTransport(c,e){
  if(c.mode==='test'&&!c.hosted&&c.selected.EMAIL==='outbox')
    return async()=>Response.json({id:'local-'+randomUUID()});
  if(authorized(c,'transactions')&&authorized(c,'email'))return resend(c,e);
  return null;
}
function ineligible(item) {
  if(item.blocked)return 'suppressed';
  if(!item.eligible||!Object.hasOwn(topics,item.template)||item.muted?.includes(notificationGroup(item.kind)))return 'cancelled';
}
const recipient=`n.kind,m.email AS "to",m.status='ACTIVE' AND m.notifications AND m.verified_at IS NOT NULL AS eligible,
  (SELECT muted_groups FROM reviewer_profiles p WHERE p.account_id=m.account_id) AS muted,
  EXISTS(SELECT 1 FROM mail_suppression s WHERE s.account_id=m.account_id) AS blocked`;
async function finishAttempt(db,row,state,receipt){
  return db.transaction(async tx=>{
    if(state==='queued'){
      // A preference or address may have changed while the provider was responding.
      // Preference updates lock this member. Read the profile in a fresh snapshot after any wait.
      await tx.query(`SELECT 1 FROM notifications n JOIN members m USING(account_id)
        WHERE n.id=$1 FOR SHARE OF m`,[row.id]);
      const current=(await tx.query(`SELECT ${recipient} FROM notifications n JOIN members m USING(account_id)
        WHERE n.id=$1`,[row.id])).rows[0];
      state=current?.to===row.to?(ineligible({...current,template:row.template})??'queued'):'cancelled';
    }
    const updated=await tx.query(`UPDATE transaction_mail SET
      state=CASE WHEN retry_blocked AND $2::text='queued' THEN 'cancelled' ELSE $2 END,
      provider_id=$3,changed_at=now(),
      due_at=now()+interval '60 seconds'*attempts WHERE notification_id=$1 AND state='sending' RETURNING state`,[row.id,state,receipt]);
    return updated.rows[0]?.state??'unknown';
  });
}
export async function drainMail(db,c,send=transactionTransport(c,process.env)){
  await db.query(`UPDATE transaction_mail SET state='unknown',changed_at=now()
    WHERE environment=$1 AND state='sending' AND changed_at<now()-interval '5 minutes'`,[c.mode]);
  if(!send||!(c.mode==='test'&&!c.hosted||authorized(c,'transactions')&&authorized(c,'email')))return null;
  const row=await db.transaction(async tx=>{
    // Serialize the rate check and claim only. No network IO under DB locks.
    if(!(await tx.query('SELECT pg_try_advisory_xact_lock(130026) AS ok')).rows[0].ok)return;
    const item=(await tx.query(`SELECT t.notification_id AS id,t.template,t.attempts,${recipient}
      FROM transaction_mail t JOIN notifications n ON n.id=t.notification_id JOIN members m USING(account_id)
      WHERE t.environment=$1 AND t.environment=(SELECT mode FROM runtime_environment)
      AND t.state='queued' AND t.due_at<=now() AND t.attempts<3
      AND (SELECT count(*) FROM transaction_mail WHERE claimed_at>now()-interval '1 minute')<30
      ORDER BY t.due_at,t.notification_id LIMIT 1 FOR UPDATE OF t SKIP LOCKED`,[c.mode])).rows[0];
    if(!item)return;
    const skip=ineligible(item);
    if(skip){
      await tx.query('UPDATE transaction_mail SET state=$2,changed_at=now() WHERE notification_id=$1',[item.id,skip]);
      return {skip:true};
    }
    await tx.query("UPDATE transaction_mail SET state='sending',attempts=attempts+1,claimed_at=now(),changed_at=now() WHERE notification_id=$1",[item.id]);
    return item;
  });
  if(!row)return null;
  if(row.skip)return 'skipped';
  let state='unknown',receipt=null;
  try{
    const response=await send({id:row.id,to:row.to,template:row.template});
    if(response.ok){
      const value=(await response.json()).id;
      if(typeof value==='string'&&/^[\w-]{1,128}$/.test(value)){receipt=value;state='accepted'}
    }else if(response.status===429&&row.attempts<2)state='queued';
    else if(response.status>=400&&response.status<500&&response.status!==408)state='failed';
  }catch{/* The provider might have received it. No replay. */}
  try{
    return await finishAttempt(db,row,state,receipt);
  }catch(error){
    // A receipt already bound to another notice cannot prove this delivery.
    if(!receipt||error.code!=='23505')throw error;
    return finishAttempt(db,row,'unknown',null);
  }
}

// Internal only. An external receiver must first verify the provider's receipt.
export async function recordReceipt(db,providerId,state){
  if(!['delivered','bounced'].includes(state))throw Error('Invalid receipt');
  return db.transaction(async tx=>{
    const item=(await tx.query(`UPDATE transaction_mail t SET state=$2,changed_at=now()
      FROM notifications n WHERE n.id=t.notification_id AND t.provider_id=$1
      AND (t.state='accepted' OR t.state='delivered' AND $2='bounced') RETURNING n.account_id`,[providerId,state])).rows[0];
    if(item&&state==='bounced')await tx.query('INSERT INTO mail_suppression(account_id) VALUES($1) ON CONFLICT DO NOTHING',[item.account_id]);
    return !!item;
  });
}
