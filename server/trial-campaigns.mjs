import {forbidden,oneRow} from './auth/security.mjs';
import {channelRules} from './compliance/policies.mjs';
import {guard} from './measurement.mjs';
import {audit} from './records.mjs';
import {reviewerRestriction} from './reviewer-profile.mjs';
import {invalid,requireThat,uuid} from './validation.mjs';

const channels=['blog','instagram','youtube'];
const identity=`SELECT m.account_id,i.subject FROM members m JOIN social_identities i USING(account_id)
  WHERE m.status='ACTIVE' AND m.social_verified_at IS NOT NULL AND i.provider='kakao'
    AND i.subject LIKE ('trial:v1:'||m.role||':%')`;

// otherSubject must be derived from the SAME one-use Kakao ticket, never a
// request field. Keep only the two app member IDs, never the unscoped subject.
export async function pairTrial(tx,member,otherSubject){
  const business=member.role==='business';
  forbidden((business||member.role==='reviewer')&&tx.mode!=='production');
  const self=await oneRow(tx,identity+' AND m.account_id=$1 AND m.role=$2',[member.account_id,member.role]);
  forbidden(self);
  // If both profiles are being enrolled concurrently, the second transaction
  // sees the first profile after it commits, irrespective of its role.
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['trial-pair:'+(business?self.subject:otherSubject)]);
  const other=await oneRow(tx,identity+' AND i.subject=$1 AND m.role=$2',[otherSubject,business?'reviewer':'business']);
  if(!other)return;
  const ids=business?[self.account_id,other.account_id]:[other.account_id,self.account_id];
  await tx.query(`INSERT INTO trial_pairs(business_id,reviewer_id) VALUES($1,$2)
    ON CONFLICT(business_id,reviewer_id) DO NOTHING`,ids);
}

function value(b,key,label,max){
  const v=typeof b[key]==='string'?b[key].trim():'';
  if(!v||v.length>max||v.includes('\0'))invalid(key,label+' 항목에 1~'+max+'자를 입력해 주세요.');
  return v;
}
async function recruitment(tx,channel){
  await guard(tx,'recruitment');
  const available=(await channelRules(tx)).some(r=>r.enabled&&r.mission_type==='experience'&&
    channels.includes(r.channel)&&(channel==='any'||channel===r.channel));
  requireThat(available,'지금은 이 채널에서 모집할 수 없어요.',403,'CHANNEL');
}
async function publish(tx,s,b,today){
  const title=value(b,'title','제목',80),place=value(b,'place','장소',80);
  const benefit=value(b,'benefit','제공 혜택',200),mission=value(b,'mission','미션',500);
  const capacity=typeof b.capacity==='string'&&/^\d+$/.test(b.capacity)?Number(b.capacity):b.capacity;
  if(!Number.isSafeInteger(capacity)||capacity<1||capacity>100)invalid('capacity','모집 인원은 1~100명으로 입력해 주세요.');
  const d=typeof b.deadline==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.deadline)?Date.parse(b.deadline):NaN;
  if(!Number.isFinite(d)||new Date(d).toISOString().slice(0,10)!==b.deadline||d<Date.parse(today)||d>Date.parse(today)+60*86400000)
    invalid('deadline','마감일은 오늘부터 60일 이내의 날짜로 선택해 주세요.');
  if(![...channels,'any'].includes(b.channel))invalid('channel','모집 채널을 선택해 주세요.');
  await recruitment(tx,b.channel);
  const {id}=await oneRow(tx,`INSERT INTO trial_campaigns
    (business_id,organization_id,title,place,benefit,mission,capacity,deadline,channel)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [s.account_id,s.organization_id,title,place,benefit,mission,capacity,b.deadline,b.channel]);
  await audit(tx,s.account_id,null,'trial.campaign.publish',id,'비공개 시험 모집 등록');
}

// Both list and mutation queries use this scope. Unknown IDs and campaigns
// belonging to another pair have the same response. No business ID from JSON.
const scope=(joins='')=>`FROM trial_campaigns c JOIN organizations o ON o.id=c.organization_id
  JOIN organization_checks oc ON oc.organization_id=c.organization_id AND oc.owner_id=c.business_id
  JOIN members m ON m.account_id=c.business_id AND m.status='ACTIVE' AND m.role='business'
  ${joins}
  WHERE c.business_id=$1 AND ($2::text IS NULL OR c.organization_id=$2) AND oc.state IN ('pending','verified')`;
const open=`c.closed_at IS NULL AND c.deadline>=(now() AT TIME ZONE 'Asia/Seoul')::date`;
async function change(tx,s,b,params){
  const id=uuid(b.campaignId,'campaignId');
  const campaign=await oneRow(tx,`SELECT c.channel,c.capacity,c.business_id,${open} AS open ${scope()}
    AND c.id=$3 FOR UPDATE OF c`,[...params,id]);
  requireThat(campaign,'시험 모집을 찾을 수 없어요.',404,'NOT_FOUND');
  if(b.action==='withdraw'){
    const removed=await oneRow(tx,'DELETE FROM trial_applications WHERE campaign_id=$1 AND reviewer_id=$2 RETURNING 1',[id,s.account_id]);
    requireThat(removed,'이미 취소했거나 신청 내역이 없어요.');
    await audit(tx,s.account_id,null,'trial.application.withdraw',id,'시험 신청 취소');
    return;
  }
  requireThat(campaign.open,'이미 마감된 시험 모집이에요.');
  if(b.action==='close'){
    await tx.query('UPDATE trial_campaigns SET closed_at=now() WHERE id=$1',[id]);
    await audit(tx,s.account_id,null,'trial.campaign.close',id,'시험 모집 마감');
    return;
  }
  const message=value(b,'message','신청 메시지',300);
  await recruitment(tx,campaign.channel);
  requireThat(!await reviewerRestriction(tx,s.account_id),'현재 새 신청이 제한돼 있어요.',403,'ACTIVITY_RESTRICTED');
  const {count,applied}=await oneRow(tx,`SELECT count(*)::int AS count,bool_or(reviewer_id=$2) AS applied
    FROM trial_applications WHERE campaign_id=$1`,[id,s.account_id]);
  requireThat(!applied,'이미 신청한 시험 모집이에요.',409,'DUPLICATE');
  requireThat(count<campaign.capacity,'모집 인원이 모두 찼어요.');
  await tx.query(`INSERT INTO trial_applications(campaign_id,business_id,reviewer_id,message)
    VALUES($1,$2,$3,$4)`,[id,campaign.business_id,s.account_id,message]);
  await audit(tx,s.account_id,null,'trial.application.apply',id,'시험 신청 접수');
}

export async function trialBoard(tx,s,b){
  const business=s.role==='business';
  forbidden(tx.mode!=='production'&&(business||s.role==='reviewer')&&s.onboarded_at&&
    await oneRow(tx,identity+' AND m.account_id=$1 AND m.role=$2',[s.account_id,s.role]));
  if(business)forbidden(s.organization_id&&await oneRow(tx,`SELECT 1 FROM organization_checks
    WHERE organization_id=$1 AND owner_id=$2 AND state IN ('pending','verified') FOR SHARE`,[s.organization_id,s.account_id]));
  const pair=await oneRow(tx,'SELECT business_id FROM trial_pairs WHERE '+(business?'business_id':'reviewer_id')+'=$1',[s.account_id]);
  const params=business?[s.account_id,s.organization_id]:[pair?.business_id??null,null];
  const {today}=await oneRow(tx,"SELECT to_char(now() AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD') AS today");
  if(b!==undefined){
    forbidden(b&&(business?['publish','close']:['apply','withdraw']).includes(b.action));
    if(b.action==='publish')await publish(tx,s,b,today);
    else await change(tx,s,b,params);
  }
  // A pair has just one reviewer. The unique pair and campaign keys ensure
  // at most one application per campaign, even when capacity is larger.
  const details=business?`CASE WHEN a.reviewer_id IS NULL THEN '[]'::jsonb ELSE
      jsonb_build_array(jsonb_build_object('nickname',u.nickname,'message',a.message,'appliedAt',a.applied_at))
      END AS applicants,false AS applied`:'a.reviewer_id IS NOT NULL AS applied';
  const {rows:campaigns}=await tx.query(`SELECT c.id,c.title,c.place,c.benefit,c.mission,c.capacity,c.channel,
      to_char(c.deadline,'YYYY-MM-DD') AS deadline,o.name AS brand,${open} AS open,
      (a.reviewer_id IS NOT NULL)::int AS count,${details}
    ${scope(`LEFT JOIN trial_applications a ON a.campaign_id=c.id
      LEFT JOIN accounts u ON u.id=a.reviewer_id`)}
    ORDER BY c.created_at DESC,c.id`,params);
  return {paired:!!pair,today,campaigns};
}
