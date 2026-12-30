import {recordSharing} from './compliance/application-sharing.mjs';

import {access,seal} from './compliance/common.mjs';
import {permittedChannels} from './compliance/campaigns.mjs';
import { reviewerRestriction } from './reviewer-profile.mjs';
import { requirePremier } from './creator-membership.mjs';
import { normalizeMedia } from '../app/data/creator-media.ts';
import { refreshGrowth } from './reviewer-growth.mjs';
import { randomUUID } from 'node:crypto';
import { admin, reviewer, manageable, getCampaign, applicationAllowed } from './campaigns.mjs';
import { one, audit, notify } from './records.mjs';
import { choice, channels, date, https, integer, list, requireThat, text, uuid, yes } from './validation.mjs';

async function context(tx,id) {
  uuid(id);
  const {campaign_id} = await one(tx,'SELECT campaign_id FROM applications WHERE id=$1',[id]);
  const campaign = await getCampaign(tx,campaign_id,true);
  const application = await one(tx,'SELECT * FROM applications WHERE id=$1 FOR UPDATE',[id]);
  return {campaign,application};
}
function owner(actor,a) {
  requireThat(actor?.id===a.reviewer_id,'신청 내역을 찾을 수 없어요.',404,'NOT_FOUND');
}
import {conversion,guard} from './measurement.mjs';
export async function apply(tx,actor,id,b,now) {
  reviewer(actor);
  requireThat(!await reviewerRestriction(tx,actor.id),'현재 새 체험단 신청이 제한돼 있어요. 운영자에게 문의해 주세요.',403,'ACTIVITY_RESTRICTED');
  const c=await getCampaign(tx,id,true);
  if(tx.vault&&!c.free_recruitment)requireThat(await applicationAllowed(tx,c),'현재 모집이 제한된 조직입니다.',403,'NO_ENTITLEMENT');
  requireThat(c.state==='open' && Date.parse(c.recruit_start)<=Date.parse(now) &&
    Date.parse(now)<Date.parse(c.recruit_end),'모집 중인 체험단에만 신청할 수 있어요.');
  if(c.free_recruitment)requireThat(await applicationAllowed(tx,c),'현재 무료 모집이 제한된 공고입니다.',403,'RECRUITMENT_RESTRICTED');
  requireThat(b.agree===true,'필수 조건에 동의해 주세요.',422,'VALIDATION');
  const sharing=await recordSharing(tx,c,b);
  const channel=choice(b.channel,'channel',c.channels);
  if(tx.vault)requireThat(await permittedChannels(tx,[channel]),'현재 모집이 중단된 채널입니다.',403,'CHANNEL');
  let channelUrl=https(b.channelUrl,'channelUrl');
  if(c.details.premierChannel){
    requireThat(channel===c.details.premierChannel,'이 공고의 프리미어 채널로 신청해 주세요.',403,'PREMIER_REQUIRED');
    const approved=await requirePremier(tx,actor,channel);
    requireThat(approved&&normalizeMedia(channel,channelUrl)?.url===approved,
      '프리미어 심사를 통과한 채널 주소로만 신청할 수 있어요.',403,'PREMIER_REQUIRED');
    channelUrl=approved;
  }
  // A saved channel may have been removed, or the session changed in another tab.
  if(b.profileRevision!=null){
    const profile=(await tx.query(`SELECT preferences FROM reviewer_profiles
      WHERE account_id=$1 AND revision=$2 FOR SHARE`,[actor.id,uuid(b.profileRevision,'profileRevision')])).rows[0];
    requireThat(profile?.preferences.links?.some(link=>link.type===channel&&link.url===b.channelUrl),
      '저장한 채널이 변경됐어요. 프로필을 확인하고 공고를 새로고침해 주세요.',409,'PROFILE_CHANGED');
  }
  const row=(await tx.query(`INSERT INTO applications(id,campaign_id,reviewer_id,channel,channel_url,message,plan,availability)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(campaign_id,reviewer_id) DO NOTHING RETURNING *`,
  [randomUUID(),id,actor.id,channel,channelUrl,text(b.message,'message',2000),
    text(b.plan,'plan',2000),text(b.availability,'availability',500,c.kind==='visit')])).rows[0];
  requireThat(row,'이미 신청한 체험단이에요.',409,'DUPLICATE');
  await guard(tx,'recruitment');
  await conversion(tx,actor.id,'application_complete',{key:row.id,campaign:id});
  await audit(tx,actor.id,id,'application.apply',row.id,'신청 접수',{
    ...sharing,reward:{campaignVersion:c.version,stamps:c.stamps,sticker_id:c.sticker_id}
  });
  await notify(tx,actor.id,'application_received',id,'신청이 접수됐어요.');
  return row;
}
export async function cancelApplication(tx,actor,id) {
  reviewer(actor);
  const {campaign:c,application:a}=await context(tx,id);
  owner(actor,a);
  if(a.status==='cancelled')return a;
  requireThat(['applied','reserve'].includes(a.status)&&['open','closed','selecting'].includes(c.state),'현재 신청을 취소할 수 없어요.');
  const row=(await tx.query("UPDATE applications SET status='cancelled' WHERE id=$1 RETURNING *",[id])).rows[0];
  await audit(tx,actor.id,c.id,'application.cancel',id,'리뷰어 신청 취소');
  return row;
}
export async function decideApplications(tx,actor,campaignId,b) {
  admin(actor);
  const c=await getCampaign(tx,campaignId,true);
  manageable(actor,c);
  requireThat(c.state==='selecting','선정 중인 체험단에서 처리할 수 있어요.');
  const ids=list(b.ids,'ids',uuid,100), next=choice(b.status,'status',['selected','reserve','excluded','applied']);
  requireThat(ids.length,'신청자를 선택해 주세요.',422,'VALIDATION');
  const reason=text(b.reason,'reason',500);
  const rows=(await tx.query('SELECT * FROM applications WHERE campaign_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE',
    [campaignId,ids])).rows;
  requireThat(rows.length===ids.length,'신청자를 찾을 수 없어요.',404,'NOT_FOUND');
  const changed=rows.filter(a=>a.status!==next);
  requireThat(!changed.some(a=>a.status==='cancelled'),'취소된 신청은 처리할 수 없어요.');
  if(next==='selected'){
    const {n}= (await tx.query("SELECT count(*)::int AS n FROM applications WHERE campaign_id=$1 AND status='selected'",[campaignId])).rows[0];
    requireThat(n+changed.length<=c.quota,'선정 정원을 초과했어요.',409,'QUOTA_FULL');
  }
  for(const a of changed){
    if(a.status==='selected'){
      const op=await one(tx,'SELECT state FROM operations WHERE application_id=$1',[a.id]);
      requireThat(op.state==='pending','체험이 진행된 선정은 취소할 수 없어요.');
      await tx.query('DELETE FROM operations WHERE application_id=$1',[a.id]);
    }
    if(next==='selected')await tx.query("INSERT INTO operations(application_id,state) VALUES($1,'pending')",[a.id]);
    await tx.query("UPDATE applications SET status=$2,selected_at=CASE WHEN $2='selected' THEN now() ELSE NULL END WHERE id=$1",[a.id,next]);
    await audit(tx,actor.id,c.id,'application.decision',a.id,reason,{from:a.status,to:next});
    const kind=next==='selected'?'selected':next==='reserve'?'reserve':next==='excluded'||a.status==='selected'||a.status==='reserve'?'excluded':null;
    if(kind==='selected')await conversion(tx,a.reviewer_id,'reviewer_selected',{key:a.id,campaign:c.id});
    if(kind){
      const messages={selected:'체험단에 선정됐어요.',reserve:'예비로 선정됐어요. 최종 결과를 기다려 주세요.',
        excluded:'이번 모집의 선정 대상에서 제외됐어요.',applied:'선정 상태가 신청 완료로 변경됐어요.'};
      await notify(tx,a.reviewer_id,kind,c.id,c.title+' · '+messages[next]);
    }
  }
  return {updated:changed.length};
}
export async function applicationNote(tx,actor,id,b) {
  const {campaign,application}=await context(tx,id);
  manageable(actor,campaign);
  await audit(tx,actor.id,campaign.id,'application.note',application.id,text(b.reason,'reason',500));
  return {saved:true};
}
const moves={
  visit:{pending:['scheduled'],scheduled:['scheduled','completed','no_show','disputed'],no_show:['disputed'],disputed:['scheduled','completed','no_show']},
  delivery:{pending:['preparing'],preparing:['shipped'],shipped:['received','disputed'],received:['completed','disputed'],disputed:['received','completed']},
  editorial:{pending:['completed','disputed'],disputed:['completed']},
};
export async function updateExperience(tx,actor,id,b) {
  const {campaign:c,application:a}=await context(tx,id);
  const own=actor?.role==='reviewer';
  if(own)owner(actor,a); else manageable(actor,c);
  requireThat(a.status==='selected'&&c.state==='experiencing','체험 진행 중인 선정자만 처리할 수 있어요.');
  const old=await one(tx,'SELECT * FROM operations WHERE application_id=$1',[id]);
  const action=text(b.action,'action',40);
  const reason=text(b.reason,'reason',500);
  if(action==='request_schedule'){
    requireThat(own&&c.kind==='visit'&&['pending','scheduled'].includes(old.state),'일정 변경을 요청할 수 없어요.');
    await tx.query('UPDATE operations SET schedule_request=$2,updated_at=now() WHERE application_id=$1',[id,reason]);
    await audit(tx,actor.id,c.id,'experience.schedule_request',id,reason);
    return {state:old.state,requested:true};
  }
  if(action==='shipping_info'){
    if(!own||!tx.vault)admin(actor);
    if(tx.vault&&actor.role==='admin')requireThat(tx.member.recent,'최근 인증이 필요합니다.',403,'MFA_REQUIRED');
    requireThat(c.kind==='delivery'&&['pending','preparing'].includes(old.state),'배송 정보를 수정할 수 없어요.');
    const s=b.shipping;
    requireThat(s&&typeof s==='object','배송 정보를 확인해 주세요.',422,'VALIDATION');
    const shipping={name:text(s.name,'name',80),address:text(s.address,'address',350),phone:text(s.phone,'phone',30)};
    await tx.query('UPDATE operations SET shipping=$2,updated_at=now() WHERE application_id=$1',[id,JSON.stringify(tx.vault?{encrypted:seal(tx,'shipping:'+id,shipping)}:shipping)]);
    if(tx.vault)await access(tx,actor.id,id,'shipping.update');
    await audit(tx,actor.id,c.id,'experience.shipping_info',id,'배송 정보 저장');
    return {state:old.state,saved:true};
  }
  if(actor.role==='business')requireThat(!['received','disputed'].includes(action),'이 상태는 운영자나 리뷰어가 처리해요.',403,'FORBIDDEN');
  requireThat(!own||c.kind==='delivery'&&action==='received','체험 관리 권한이 필요해요.',403,'FORBIDDEN');
  requireThat(moves[c.kind][old.state]?.includes(action),'허용되지 않는 체험 상태 변경이에요.');
  const schedule=action==='scheduled'?date(b.scheduledAt,'scheduledAt'):old.scheduled_at;
  if(action==='scheduled')requireThat(Date.parse(schedule)>=Date.parse(c.experience_start)&&Date.parse(schedule)<=Date.parse(c.experience_end),'체험 기간 안의 일정을 선택해 주세요.',422,'VALIDATION');
  const tracking=action==='shipped'?text(b.tracking,'tracking',100):old.tracking;
  const row=(await tx.query(`UPDATE operations SET state=$2,scheduled_at=$3,tracking=$4,updated_at=now(),
    preferred_at=CASE WHEN $2='scheduled' THEN NULL ELSE preferred_at END,
    shipped_at=CASE WHEN $2='shipped' THEN now() ELSE shipped_at END,
    received_at=CASE WHEN $2='received' THEN COALESCE(received_at,now()) ELSE received_at END,
    completed_at=CASE WHEN $2='completed' THEN COALESCE(completed_at,now()) ELSE completed_at END,
    schedule_request=CASE WHEN $2='scheduled' THEN NULL ELSE schedule_request END WHERE application_id=$1
    RETURNING state,scheduled_at,tracking,schedule_request`,[id,action,schedule,tracking])).rows[0];
  if(action==='completed')await conversion(tx,a.reviewer_id,'experience_complete',{key:id,campaign:c.id});
  await audit(tx,actor.id,c.id,'experience.state',id,reason,{from:old.state,to:action,...(action==='scheduled'?{scheduledAt:schedule}:{})});
  await notify(tx,a.reviewer_id,c.kind==='visit'?'visit_status':'experience_status',c.id,
    action==='scheduled'?'방문 일정이 변경됐어요.':c.kind==='delivery'?'배송·체험 상태가 변경됐어요.':'체험 상태가 변경됐어요.');
  return row;
}
export async function submitReview(tx,actor,id,b,now) {
  reviewer(actor);
  const {campaign:c,application:a}=await context(tx,id);
  owner(actor,a);
  const op=await one(tx,'SELECT state FROM operations WHERE application_id=$1',[id]);
  requireThat(a.status==='selected'&&op.state==='completed'&&['experiencing','reviewing'].includes(c.state)&&
    new Date(now)<=new Date(c.review_due),'체험 완료 후 리뷰 마감 전까지 제출할 수 있어요.');
  const existing=(await tx.query('SELECT * FROM reviews WHERE application_id=$1 FOR UPDATE',[id])).rows[0];
  requireThat(!existing||existing.status==='changes','제출된 리뷰는 보완 요청을 받은 후 다시 제출할 수 있어요.');
  const channel=choice(b.channel,'channel',channels);
  requireThat(channel===a.channel,'신청한 채널로 제출해 주세요.',422,'VALIDATION');
  requireThat(b.disclosed===true&&b.experienced===true,'체험과 제공 사실 표시를 확인해 주세요.',422,'VALIDATION');
  const checks=list(b.missions,'missions',(i,key)=>integer(i,key,0,c.details.mission.length-1));
  requireThat(checks.length===c.details.mission.length,'모든 필수 미션을 확인해 주세요.',422,'VALIDATION');
  const data={channel,url:https(b.url,'url'),additional:list(b.additional,'additional',https,10),message:text(b.message,'message',1500,false),
    missions:checks,disclosed:true,experienced:true};
  const reviewId=existing?.id??randomUUID(), revision=(existing?.revision??0)+1;
  await tx.query(`INSERT INTO reviews(id,application_id,status,revision) VALUES($1,$2,'submitted',$3)
    ON CONFLICT(id) DO UPDATE SET status='submitted',revision=excluded.revision`,[reviewId,id,revision]);
  await tx.query('INSERT INTO review_submissions(review_id,revision,content,submitted_at) VALUES($1,$2,$3,$4)',[reviewId,revision,JSON.stringify(data),now]);
  await tx.query('DELETE FROM reviewer_review_drafts WHERE application_id=$1',[a.id]);
  await conversion(tx,actor.id,'review_submitted',{key:reviewId,campaign:c.id});
  await audit(tx,actor.id,c.id,'review.submit',reviewId,revision>1?'리뷰 재제출':'리뷰 제출',{revision});
  return {id:reviewId,revision,status:'submitted'};
}
export async function moderate(tx,actor,id,b) {
  admin(actor);
  uuid(id);
  const {application_id}=await one(tx,'SELECT application_id FROM reviews WHERE id=$1',[id]);
  const {campaign:c,application:a}=await context(tx,application_id);
  const r=await one(tx,'SELECT * FROM reviews WHERE id=$1 FOR UPDATE',[id]);
  const decision=choice(b.decision,'decision',['approved','changes','rejected']);
  if(r.status==='approved'&&decision==='approved'&&r.revision===b.revision)return r;
  requireThat(['experiencing','reviewing'].includes(c.state)&&r.status==='submitted'&&b.revision===r.revision,'검수할 수 없는 리뷰 또는 제출 버전이에요.');
  const reason=text(b.reason,'reason',500,decision!=='approved');
  const criteria={experienced:yes(b.experienced,'experienced'),mission:yes(b.mission,'mission'),disclosed:yes(b.disclosed,'disclosed')};
  if(decision==='approved')requireThat(Object.values(criteria).every(Boolean),'체험, 미션, 제공 표기를 확인해야 승인할 수 있어요.',422,'VALIDATION');
  await tx.query('INSERT INTO review_decisions(id,review_id,revision,actor_id,decision,reason,criteria) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [randomUUID(),id,r.revision,actor.id,decision,reason,JSON.stringify(criteria)]);
  const row=(await tx.query('UPDATE reviews SET status=$2 WHERE id=$1 RETURNING *',[id,decision])).rows[0];
  if(decision==='approved'){
    await conversion(tx,a.reviewer_id,'review_approved',{key:id,campaign:c.id});
    await one(tx,'SELECT account_id FROM stamp_wallets WHERE account_id=$1 FOR UPDATE',[a.reviewer_id]);
    // The application audit is append-only. Older applications have no snapshot
    // and keep the original locked-campaign rules.
    const promise=(await tx.query(`SELECT changes->'reward' AS terms FROM audit_events
      WHERE campaign_id=$1 AND action='application.apply' AND target=$2 AND actor_id=$3
      ORDER BY created_at LIMIT 1`,[c.id,a.id,a.reviewer_id])).rows[0]?.terms??c;
    if(promise.stamps>0){
      await tx.query('INSERT INTO stamp_ledger(id,account_id,campaign_id,review_id,amount,reason) VALUES($1,$2,$3,$4,$5,$6)',
        [randomUUID(),a.reviewer_id,c.id,id,promise.stamps,'리뷰 미션 승인']);
      await conversion(tx,a.reviewer_id,'stamp_earned',{key:id,campaign:c.id});
      await notify(tx,a.reviewer_id,'stamps_awarded',c.id,'스탬프 '+promise.stamps+'개가 적립됐어요.');
    }
    const earned=await tx.query('INSERT INTO user_stickers(account_id,sticker_id,review_id,campaign_id) VALUES($1,$2,$3,$4) ON CONFLICT(account_id,sticker_id) DO NOTHING RETURNING sticker_id',
      [a.reviewer_id,promise.sticker_id,id,c.id]);
    if(earned.rows.length)await conversion(tx,a.reviewer_id,'sticker_earned',{key:id,campaign:c.id});
    if(earned.rows.length)await notify(tx,a.reviewer_id,'sticker_awarded',c.id,'새로운 스티커를 획득했어요.','sticker:'+a.reviewer_id+':'+promise.sticker_id);
  }
  await audit(tx,actor.id,c.id,'review.decision',id,reason||'검수 승인',{decision,revision:r.revision});
  await refreshGrowth(tx,a.reviewer_id);
  const messages={approved:'리뷰 미션이 승인됐어요.',changes:'리뷰 보완 요청이 도착했어요.',rejected:'리뷰 미션이 반려됐어요.'};
  await notify(tx,a.reviewer_id,'review_'+decision,c.id,messages[decision]);
  return row;
}
export async function adjustStamps(tx,actor,b) {
  admin(actor);
  const account=text(b.accountId,'accountId',80), amount=integer(b.amount,'amount',-10000,10000);
  requireThat(amount!==0,'조정 수량이 0일 수 없어요.',422,'VALIDATION');
  const reason=text(b.reason,'reason',500);
  await one(tx,'SELECT account_id FROM stamp_wallets WHERE account_id=$1 FOR UPDATE',[account]);
  const {n}= (await tx.query('SELECT COALESCE(sum(amount),0)::int AS n FROM stamp_ledger WHERE account_id=$1',[account])).rows[0];
  requireThat(n+amount>=0,'잔액이 부족해요.');
  const entry=(await tx.query('INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES($1,$2,$3,$4) RETURNING *',[randomUUID(),account,amount,reason])).rows[0];
  await audit(tx,actor.id,null,'stamp.adjust',entry.id,reason,{amount});
  return entry;
}
export async function reminders(tx,actor,now) {
  if(actor?.role!=='reviewer')return;
  const due=new Date(Date.parse(now)+48*3600000).toISOString();
  const rows=(await tx.query(`SELECT a.id,c.id AS campaign_id FROM applications a
    JOIN campaigns c ON c.id=a.campaign_id JOIN operations o ON o.application_id=a.id
    LEFT JOIN reviews r ON r.application_id=a.id WHERE a.reviewer_id=$1 AND a.status='selected'
    AND o.state='completed' AND c.state IN ('experiencing','reviewing') AND c.review_due BETWEEN $2 AND $3
    AND (r.id IS NULL OR r.status='changes')`,[actor.id,now,due])).rows;
  for(const row of rows)await notify(tx,actor.id,'review_due',row.campaign_id,'리뷰 제출 마감이 48시간 이내예요.','review_due:'+row.id);
}
