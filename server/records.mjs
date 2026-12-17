import {stageTransaction} from './transaction-mail.mjs';

import {randomUUID} from 'node:crypto';
import {requireThat} from './validation.mjs';
export async function one(tx,sql,params=[]) {
  const row=(await tx.query(sql,params)).rows[0];
  requireThat(row,'항목을 찾을 수 없어요.',404,'NOT_FOUND');
  return row;
}
const campaignMessages={
  closed:'모집이 마감됐어요.',selecting:'선정이 시작됐어요.',approved:'캠페인 검토가 완료됐어요.', changes:'캠페인 보완 요청이 도착했어요.', open:'모집이 시작됐어요.',
  completed:'캠페인이 종료되어 결과 보고서를 확인할 수 있어요.',cancelled:'캠페인이 취소됐어요.',
};
const eventMessages={
  'application.apply':'새로운 신청자가 있어요.', 'application.decision':'리뷰어 선정 상태가 변경됐어요.',
  'experience.schedule_request':'방문 일정 변경 요청을 확인해 주세요.', 'experience.state':'방문·배송 상태가 변경됐어요.',
  'review.submit':'새로운 리뷰가 제출됐어요.', 'review.decision':'리뷰 검수가 완료됐어요.',
};
export async function audit(tx,actor,campaign,action,target,reason,changes={}) {
  await tx.query(`INSERT INTO audit_events(id,actor_id,campaign_id,action,target,reason,changes)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[randomUUID(),actor,campaign,action,target,reason,JSON.stringify(changes)]);
  if(!campaign)return;
  let message=action==='campaign.state'?campaignMessages[changes.to]:eventMessages[action];
  if(!message)return;
  if(action==='campaign.state'&&changes.to==='closed'&&(await tx.query(`SELECT 1 FROM campaigns c WHERE id=$1 AND quota>
    (SELECT count(*) FROM applications a WHERE a.campaign_id=c.id AND a.status<>'cancelled')`,[campaign])).rows.length)
    message+=' 모집 인원이 목표에 미달했어요.';
  const recipients=(await tx.query(`SELECT m.account_id,c.title FROM campaigns c JOIN memberships m ON m.organization_id=c.organization_id
    WHERE c.id=$1`,[campaign])).rows;
  for(const member of recipients)await notify(tx,member.account_id,'campaign',campaign,member.title+' · '+message);
}
export function notificationGroup(kind) {
  if(/^(stamps_awarded|sticker_awarded|level_up|achievement)$/.test(kind))return 'rewards';
  if(kind.startsWith('bookmark_'))return 'discovery';
  if(kind==='announcement')return 'announcements';
  if(/^(application_received|selected|reserve|excluded|visit_status|experience_status|review_approved)$/.test(kind))return 'activity';
  return null;
}
export async function notify(tx,account,kind,subject,message,key=null,template=kind) {
  const group=notificationGroup(kind);
  if((await tx.query('SELECT 1 FROM members WHERE account_id=$1 AND NOT notifications',[account])).rows.length)return;
  if(group&&(await tx.query('SELECT 1 FROM reviewer_profiles WHERE account_id=$1 AND $2=ANY(muted_groups)',[account,group])).rows.length)return;
  const added=await tx.query(`INSERT INTO notifications(id,account_id,kind,subject,message,dedupe_key)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(dedupe_key) DO NOTHING RETURNING id`,[randomUUID(),account,kind,subject,message,key]);
  if(added.rows.length)await stageTransaction(tx,added.rows[0].id,template);
}
