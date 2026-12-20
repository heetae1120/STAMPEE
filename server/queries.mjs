
import { LEDGER_SOURCE } from './analytics/stamps.mjs';
import { admin, getCampaign, manageable } from './campaigns.mjs';
import { one } from './records.mjs';
import { reviewOverdue } from './reviewer-profile.mjs';

const submissions = `LEFT JOIN reviews r ON r.application_id=a.id
 LEFT JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
 LEFT JOIN review_decisions d ON d.review_id=r.id AND d.revision=r.revision`;

export async function activity(tx,actor,now,{classifyStamps=false}={}) {
  const id=actor.id;
  const applications=(await tx.query(`SELECT a.*, c.title,c.kind,c.state AS campaign_state,c.review_due,c.details->'mission' AS mission,
    o.state AS experience_state,o.scheduled_at,o.tracking,c.recruit_end,c.announce_at,c.details->>'benefit' AS benefit,
    r.id AS review_id,r.status AS review_status,r.revision,s.content,d.reason AS review_reason
    FROM applications a JOIN campaigns c ON c.id=a.campaign_id LEFT JOIN operations o ON o.application_id=a.id
    ${submissions} WHERE a.reviewer_id=$1 ORDER BY a.created_at DESC,a.id`,[id])).rows;
  for(const a of applications)a.review_overdue=reviewOverdue(a,now);
  const source=classifyStamps?', '+LEDGER_SOURCE+' AS source':'';
  const ledger=(await tx.query(`SELECT l.*${source} FROM stamp_ledger l WHERE l.account_id=$1 ORDER BY l.created_at DESC,l.id`,[id])).rows;
  const stickers=(await tx.query('SELECT sticker_id,campaign_id,awarded_at FROM user_stickers WHERE account_id=$1 ORDER BY awarded_at DESC',[id])).rows;
  return {applications,ledger,stickers,balance:ledger.reduce((total,row)=>total+row.amount,0)};
}
export async function manageList(tx,actor) {
  if(actor.role==='business')return (await tx.query('SELECT * FROM campaigns WHERE organization_id=$1 ORDER BY created_at DESC,id',[actor.organization_id])).rows;
  admin(actor);
  return (await tx.query('SELECT * FROM campaigns ORDER BY created_at DESC,id')).rows;
}
// Member-facing responses must not inherit newly added operator fields.
function businessApplicant(a){
  const {id,nickname,channel,status,created_at,completed,approved,mission_rate}=a;
  const brief={id,nickname,channel,status,created_at,completed,approved,mission_rate};
  if(status!=='selected')return brief;
  const {channel_url,message,plan,availability,public_profile,experience_state,scheduled_at,
    schedule_request,preferred_at,tracking,shipping_registered,review_id,review_status,submitted_at}=a;
  const content=a.content?{url:a.content.url,additional:a.content.additional,missions:a.content.missions}:null;
  return {...brief,channel_url,message,plan,availability,public_profile,experience_state,scheduled_at,
    schedule_request,preferred_at,tracking,shipping_registered,review_id,review_status,submitted_at,content};
}
export async function manageDetail(tx,actor,id,query) {
  const campaign=await getCampaign(tx,id);
  manageable(actor,campaign);
  const q='%'+(query.get('q')??'').slice(0,120)+'%', status=query.get('status')??'';
  const applicants=(await tx.query(`SELECT a.*, u.nickname,o.state AS experience_state,o.scheduled_at,o.schedule_request,o.preferred_at,o.tracking,
    o.shipping IS NOT NULL AS shipping_registered,
    r.id AS review_id,r.status AS review_status,r.revision,s.content,s.submitted_at,d.reason AS review_reason,
    CASE WHEN p.preferences->'share'='true'::jsonb THEN jsonb_build_object('avatar',p.preferences->>'avatar','bio',p.preferences->>'bio','region',p.preferences->>'region','categories',p.preferences->'categories','links',p.preferences->'links','rank',l.name) ELSE NULL END AS public_profile,
    (SELECT count(*)::int FROM applications aa JOIN operations oo ON oo.application_id=aa.id WHERE aa.reviewer_id=a.reviewer_id AND oo.state='completed' AND aa.id<>a.id) AS completed,
    (SELECT avg(jsonb_array_length(ss.content->'missions')::float / NULLIF(jsonb_array_length(cc.details->'mission'),0))
     FROM applications aa JOIN campaigns cc ON cc.id=aa.campaign_id JOIN reviews rr ON rr.application_id=aa.id AND rr.status='approved'
     JOIN review_submissions ss ON ss.review_id=rr.id AND ss.revision=rr.revision WHERE aa.reviewer_id=a.reviewer_id AND aa.id<>a.id) AS mission_rate,
    (SELECT count(*)::int FROM applications aa WHERE aa.reviewer_id=a.reviewer_id AND aa.selected_at IS NOT NULL) AS participated,
    (SELECT count(*)::int FROM applications aa JOIN reviews rr ON rr.application_id=aa.id WHERE aa.reviewer_id=a.reviewer_id AND rr.status='approved') AS approved,
    (SELECT COALESCE(jsonb_agg(h.item ORDER BY h.created_at DESC),'[]'::jsonb) FROM (
      SELECT jsonb_build_object('title',h_c.title,'category',h_c.category,'region',h_c.details->>'region','status',h_a.status,'review',h_r.status) AS item,h_a.created_at
      FROM applications h_a JOIN campaigns h_c ON h_c.id=h_a.campaign_id LEFT JOIN reviews h_r ON h_r.application_id=h_a.id
      WHERE h_a.reviewer_id=a.reviewer_id AND h_a.selected_at IS NOT NULL AND h_c.published_at IS NOT NULL
      ORDER BY h_a.created_at DESC LIMIT 10) h
    ) AS history,
    (SELECT COALESCE(jsonb_agg(jsonb_build_object('revision',rd.revision,'decision',rd.decision,'reason',rd.reason,'at',rd.created_at) ORDER BY rd.revision),'[]'::jsonb)
      FROM review_decisions rd WHERE rd.review_id=r.id) AS decisions
    FROM applications a JOIN accounts u ON u.id=a.reviewer_id LEFT JOIN operations o ON o.application_id=a.id
    LEFT JOIN reviewer_profiles p ON p.account_id=a.reviewer_id LEFT JOIN reviewer_current_level rl ON rl.reviewer_id=a.reviewer_id
    LEFT JOIN reviewer_levels l ON l.level=coalesce(rl.level,1)
    ${submissions} WHERE a.campaign_id=$1 AND ($2='' OR a.status=$2)
      AND (u.nickname ILIKE $3 OR a.channel ILIKE $3) ORDER BY a.created_at DESC,a.id`,[id,status,q])).rows;
  if(tx.vault&&actor.role==='business'){
    const visible=actor.verification==='verified'?applicants.map(businessApplicant):[];
    const rights=(await tx.query(`SELECT DISTINCT ON(review_id) review_id,allowed AND expires_at>now() AS allowed,
      purpose,channel,expires_at,conditions FROM usage_events WHERE campaign_id=$1 ORDER BY review_id,id DESC`,[id])).rows;
    for(const a of visible)a.usage=rights.find(r=>r.review_id===a.review_id&&r.allowed)??null;
    // Only the correction request is addressed to the brand. Keep the full audit trail for operators.
    const audit=(await tx.query(`SELECT action,created_at,
      CASE WHEN action='campaign.state' AND changes->>'to'='changes' THEN reason END AS reason
      FROM audit_events WHERE campaign_id=$1 AND action IN ('campaign.state','application.decision','experience.schedule_request')
      ORDER BY created_at DESC,id LIMIT 100`,[id])).rows;
    return {campaign,applicants:visible,audit};
  }
  const audit=(await tx.query(`SELECT actor_id,action,target,reason,changes,created_at FROM audit_events
    WHERE campaign_id=$1 AND ($2 OR action IN ('campaign.state','application.note','application.decision','experience.schedule_request'))
    ORDER BY created_at DESC,id LIMIT 100`,[id,actor.role==='admin'])).rows;
  return {campaign,applicants,audit};
}
export async function report(tx,actor,id) {
  const campaign=await getCampaign(tx,id);
  manageable(actor,campaign);
  const counts=await one(tx,`SELECT count(*)::int AS total,
    count(*) FILTER(WHERE a.status='cancelled')::int AS cancelled,
    count(*) FILTER(WHERE a.status='selected')::int AS selected,
    count(*) FILTER(WHERE o.state='completed')::int AS experienced,
    count(r.id)::int AS submitted,count(*) FILTER(WHERE r.status='approved')::int AS approved
    FROM applications a LEFT JOIN operations o ON o.application_id=a.id LEFT JOIN reviews r ON r.application_id=a.id
    WHERE a.campaign_id=$1`,[id]);
  const approved=(await tx.query(`SELECT a.channel,s.content FROM applications a ${submissions}
    WHERE a.campaign_id=$1 AND r.status='approved' ORDER BY s.submitted_at,a.id`,[id])).rows;
  const content=approved.flatMap(r=>[r.content.url,...r.content.additional].map(url=>({channel:r.channel,url})));
  const stamp=await one(tx,'SELECT COALESCE(sum(amount),0)::int AS stamps FROM stamp_ledger WHERE campaign_id=$1 AND review_id IS NOT NULL',[id]);
  const closed=await one(tx,`SELECT max(created_at) AS at FROM audit_events
    WHERE campaign_id=$1 AND action='campaign.state' AND changes->>'to'='completed'`,[id]);
  return {title:campaign.title,state:campaign.state,quota:campaign.quota,...counts,...stamp,
    completionRate:counts.selected?counts.approved/counts.selected:null, content,
    byChannel:Object.fromEntries([...new Set(content.map(item=>item.channel))].map(channel=>[channel,content.filter(item=>item.channel===channel).length])),
    period:{start:campaign.recruit_start,end:campaign.review_due},
    publishedAt:campaign.published_at, completedAt:closed.at};
}
export async function overview(tx,actor,now) {
  admin(actor);
  const totals=await one(tx,`SELECT
    (SELECT count(*)::int FROM campaigns) AS campaigns,
    (SELECT count(*)::int FROM campaigns WHERE state='open') AS open,
    (SELECT count(*)::int FROM applications) AS applications,
    (SELECT count(*)::int FROM applications WHERE status='selected') AS selected,
    (SELECT count(*)::int FROM operations o JOIN applications a ON a.id=o.application_id JOIN campaigns c ON c.id=a.campaign_id
      WHERE c.state='experiencing' AND o.state NOT IN ('completed','no_show','disputed')) AS experiencing,
    (SELECT count(*)::int FROM reviews WHERE status='submitted') AS pending_reviews,
    (SELECT count(*)::int FROM reviews WHERE status='approved') AS completed_reviews,
    (SELECT count(*)::int FROM applications a JOIN campaigns c ON c.id=a.campaign_id JOIN operations o ON o.application_id=a.id
      LEFT JOIN reviews r ON r.application_id=a.id WHERE a.status='selected' AND o.state='completed'
      AND c.state IN ('experiencing','reviewing','completed') AND c.review_due<$1 AND (r.id IS NULL OR r.status='changes')) AS overdue`,[now]);
  const ledger=(await tx.query('SELECT * FROM stamp_ledger ORDER BY created_at DESC,id LIMIT 100')).rows;
  const stickers=(await tx.query('SELECT * FROM user_stickers ORDER BY awarded_at DESC LIMIT 100')).rows;
  const audit=(await tx.query('SELECT * FROM audit_events ORDER BY created_at DESC,id LIMIT 100')).rows;
  return {totals,ledger,stickers,audit};
}
