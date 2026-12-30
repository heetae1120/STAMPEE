import {relatedFor} from './related.mjs';
import {conversion,paused} from './measurement.mjs';
import {freeEnabled,canOpenFree,canApplyFree} from './free-recruitment.mjs';
import {permit,canApply} from './commerce/publication.mjs';

import {needsSharing,sharingNotice} from './compliance/application-sharing.mjs';
import {assertCampaign,disclosure} from './compliance/campaigns.mjs';
import {randomUUID} from 'node:crypto';
import { campaignInput, requireThat, text, choice, uuid } from './validation.mjs';
import { notify, audit, one } from './records.mjs';

export const publicStates = ['scheduled','open','closed','selecting','experiencing','reviewing','completed'];
export const editable = ['draft','changes','pending'];
const transitions = {
  draft: ['pending','cancelled'], pending:['changes','approved','cancelled'],
  changes:['pending','cancelled'], approved:['scheduled','open','cancelled'],
  scheduled:['open','cancelled'],open:['closed','cancelled'],
  closed:['selecting','cancelled'],selecting:['experiencing','cancelled'],
  experiencing:['reviewing','cancelled'], reviewing:['completed','cancelled'],
  completed:['archived'],cancelled:['archived'],archived:[],
};
export function admin(actor) {
  requireThat(actor?.role === 'admin','운영자 권한이 필요해요.',403,'FORBIDDEN');
}
export function reviewer(actor) {
  requireThat(actor?.role === 'reviewer','리뷰어 계정이 필요해요.',403,'FORBIDDEN');
}
export function manageable(actor, campaign) {
  requireThat(actor?.role === 'admin' || actor?.role === 'business' && actor.organization_id === campaign.organization_id,
    '체험단을 찾을 수 없어요.',404,'NOT_FOUND');
}

export async function refreshStates(tx, now) {
  const due = (await tx.query(`SELECT * FROM campaigns
    WHERE (state='scheduled' AND recruit_start <= $1) OR (state='open' AND recruit_end <= $1)
    ORDER BY id FOR UPDATE`, [now])).rows;
  for (const c of due) {
    const next = Date.parse(c.recruit_end) <= Date.parse(now) ? 'closed' : 'open';
    if(c.state==='scheduled'&&c.free_recruitment){
      // Expired reservations close even when intake is paused. Never open them late.
      if(next==='open'&&!await canOpenFree(tx,c))continue;
    }else if(c.state==='scheduled'){
      const gated=(await tx.query("SELECT 1 FROM identity_runtime UNION ALL SELECT 1 FROM runtime_environment WHERE mode IN ('production','staging')")).rows.length;
      if(gated&&(!tx.gateway||!await permit(tx,c,next,now)))continue;
    }
    await audit(tx,null,c.id,'campaign.state',c.id,'모집 일정 자동 반영',{from:c.state,to:next});
    await tx.query('UPDATE campaigns SET state=$2,version=version+1 WHERE id=$1',[c.id,next]);
  }
}

export async function getCampaign(tx,id,lock=false) {
  uuid(id);
  return one(tx,'SELECT * FROM campaigns WHERE id=$1'+(lock?' FOR UPDATE':''),[id]);
}

export async function writeCampaign(tx,actor,body,id,location) {
  requireThat(['admin','business'].includes(actor?.role),'체험단 관리 권한이 필요해요.',403,'FORBIDDEN');
  let existing;
  if (id) {
    existing = await getCampaign(tx,id,true);
    manageable(actor,existing);
    requireThat(editable.includes(existing.state) && (existing.state !== 'pending' || actor.role === 'admin'),
      '검수 중이거나 공개된 캠페인의 모집 조건은 수정할 수 없어요.');
    requireThat(body.version === existing.version,'이미 다른 작업자가 수정했어요. 새로고침해 주세요.',409,'VERSION_CONFLICT');
  }
  requireThat(!existing?.brand_id || location || actor.role==='admin','사업자 캠페인 화면에서 수정해 주세요.',409,'INVALID_STATE');
  // Inline thumbnails inherit the campaign's draft, visibility and backup rules.
  // Client data URLs are never trusted, even on clone. Only a small JPEG survives.
  const embedded=typeof body.image==='string'&&body.image.startsWith('data:image/jpeg;base64,');
  // Old clients may omit the audience. Only an explicit change can remove a Premier restriction.
  const data = campaignInput({...body, image:embedded?'':body.image,
    premierChannel:body.premierChannel===undefined?existing?.details.premierChannel:body.premierChannel});
  if(body.cover||embedded){
    requireThat(!body.cover||!body.image,'사진을 하나만 선택하세요.',422,'FORMAT');
    const {thumbnail}=await import('./thumbnail.mjs');
    data.details.image=embedded&&body.image===existing?.details.image?body.image:
      await thumbnail(body.cover??{name:'cover.jpg',type:'image/jpeg',data:body.image.slice(23)});
  }
  const org = existing?.organization_id ?? (actor.role === 'business' ? actor.organization_id : text(body.organization_id,'organization_id',80));
  await one(tx,'SELECT id FROM organizations WHERE id=$1',[org]);
  await one(tx,'SELECT id FROM sticker_defs WHERE id=$1',[data.sticker]);
  const key = id ?? randomUUID();
  const fields = [data.title,data.kind,data.category,data.quota,data.stamps,data.sticker,data.allowed,...data.timings,JSON.stringify(data.details)];
  if(existing?.venue_id && data.kind !== 'visit') await tx.query('UPDATE campaigns SET venue_id=NULL WHERE id=$1',[key]);
  const rows = existing
    ? await tx.query(`UPDATE campaigns SET title=$2,kind=$3,category=$4,quota=$5,stamps=$6,sticker_id=$7,channels=$8,
       recruit_start=$9,recruit_end=$10,announce_at=$11,experience_start=$12,experience_end=$13,review_due=$14,details=$15,version=version+1
       WHERE id=$1 RETURNING *`,[key,...fields])
    : await tx.query(`INSERT INTO campaigns(id,title,kind,category,quota,stamps,sticker_id,channels,recruit_start,recruit_end,
        announce_at,experience_start,experience_end,review_due,details,slug,organization_id,free_recruitment)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
      [key,...fields,key,org,!!(location&&tx.vault&&actor.role==='business'&&freeEnabled(tx))]);
  if(location){
    const result=await tx.query('UPDATE campaigns SET brand_id=$2,venue_id=$3 WHERE id=$1 RETURNING *',[key,location.brandId,location.venueId]);
    rows.rows[0]=result.rows[0];
  }
  if(!existing)await conversion(tx,actor.id,'campaign_draft_created',{campaign:key,key});
  await audit(tx,actor.id,key,existing?'campaign.edit':'campaign.create',key,'체험단 저장',{version:rows.rows[0].version});
  return rows.rows[0];
}

export async function moveCampaign(tx,actor,id,body,now) {
  const c = await getCampaign(tx,id,true);
  manageable(actor,c);
  const next = choice(body.state,'state',Object.keys(transitions));
  if(['pending','approved','scheduled','open'].includes(next)){
    const check=(await tx.query('SELECT state FROM organization_checks WHERE organization_id=$1 FOR SHARE',[c.organization_id])).rows[0];
    requireThat(check?check.state==='verified':!(await tx.query('SELECT 1 FROM identity_runtime')).rows.length,'사업자 인증 후 모집할 수 있어요.',403,'VERIFICATION_PENDING');
  }
  requireThat(transitions[c.state].includes(next),'허용되지 않은 캠페인 상태 변경이에요.');
  if (actor.role !== 'admin') requireThat(next === 'pending','검수 요청만 할 수 있어요.',403,'FORBIDDEN');
  requireThat(body.version === c.version,'최신 상태를 다시 확인해 주세요.',409,'VERSION_CONFLICT');
  if(['pending','approved','scheduled','open'].includes(next))await assertCampaign(tx,c,next,actor,body);
  if (next === 'scheduled') requireThat(Date.parse(now) < Date.parse(c.recruit_start),'모집 시작일이 이미 지났어요.');
  if (next === 'open') requireThat(Date.parse(now) >= Date.parse(c.recruit_start) && Date.parse(now) < Date.parse(c.recruit_end),'현재 모집 가능 기간이 아니에요.');
  if (['experiencing','reviewing','completed','cancelled'].includes(next)) {
    const data = (await tx.query(`SELECT count(*) FILTER(WHERE a.status='selected')::int AS selected,
      count(*) FILTER(WHERE a.status='selected' AND o.state NOT IN ('completed','no_show','disputed'))::int AS active,
      count(*) FILTER(WHERE r.status='submitted' OR r.status='changes' AND $2::timestamptz <= c.review_due)::int AS pending,
      count(*) FILTER(WHERE a.status='selected' AND o.state='completed' AND r.id IS NULL)::int AS missing,
      count(*) FILTER(WHERE r.status='approved')::int AS approved
      FROM applications a JOIN campaigns c ON c.id=a.campaign_id
      LEFT JOIN operations o ON o.application_id=a.id LEFT JOIN reviews r ON r.application_id=a.id
      WHERE a.campaign_id=$1`,[id,now])).rows[0];
    if (next === 'experiencing') requireThat(data.selected > 0,'선정된 리뷰어가 필요해요.');
    if (next === 'reviewing') requireThat(!data.active,'진행 중인 체험을 먼저 처리해 주세요.');
    if (next === 'completed') {
      requireThat(!data.active && !data.pending,'처리 중인 체험 또는 리뷰가 남아 있어요.');
      requireThat(!data.missing || new Date(now) > new Date(c.review_due),'리뷰 제출을 기다리고 있어요.');
    }
    if (next === 'cancelled') requireThat(!data.approved,'승인된 리뷰가 있어 캠페인을 취소할 수 없어요.');
  }
  const reason = text(body.reason,'reason',500);
  const published = ['scheduled','open'].includes(next);
  requireThat(!published||!c.free_recruitment,'브랜드 소유자가 무료 모집 공개를 요청해야 해요.',403,'NO_ENTITLEMENT');
  if(tx.vault&&published)requireThat(await permit(tx,c,next,now),'유효한 구매 권리가 필요해요.',403,'NO_ENTITLEMENT');
  const row = (await tx.query(`UPDATE campaigns SET state=$2,version=version+1,published_at=CASE
    WHEN $3 THEN COALESCE(published_at, $4::timestamptz) ELSE published_at END WHERE id=$1 RETURNING *`,
  [id,next,published,now])).rows[0];
  if(tx.native&&['pending','approved'].includes(next)){
    const owner=(await tx.query('SELECT owner_id FROM organization_checks WHERE organization_id=$1',[c.organization_id])).rows[0];
    await conversion(tx,owner?.owner_id,next==='pending'?'campaign_submitted':'campaign_approved',{campaign:id,key:id});
  }
  await audit(tx,actor.id,id,'campaign.state',id,reason,{from:c.state,to:next});
  if (next === 'cancelled') {
    const apps = (await tx.query("SELECT reviewer_id FROM applications WHERE campaign_id=$1 AND status NOT IN ('cancelled','excluded')",[id])).rows;
    for(const a of apps) await notify(tx,a.reviewer_id,'campaign_cancelled',id,'체험단이 취소됐어요.');
  }
  return row;
}

function distance(a,b) {
  const rad = Math.PI/180, dy=(a.latitude-b.latitude)*rad, dx=(a.longitude-b.longitude)*rad;
  const half = Math.sin(dy/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dx/2)**2;
  return 6371*2*Math.asin(Math.sqrt(Math.min(1,half)));
}
export const approvedMap = `EXISTS (SELECT 1 FROM venues v WHERE v.id=c.venue_id AND v.verified AND v.map_approved
  AND v.profile->>'address'=c.details->'visit'->>'address'
  AND v.profile->'latitude'=c.details->'visit'->'latitude' AND v.profile->'longitude'=c.details->'visit'->'longitude')`;

export async function publicCampaigns(tx,query,now) {
  const rows = (await tx.query(`SELECT c.*, ${approvedMap} AS "mapEligible", count(a.id) FILTER (WHERE a.status<>'cancelled')::int AS applicants
    FROM campaigns c LEFT JOIN applications a ON a.campaign_id=c.id
    WHERE c.state=ANY($1) GROUP BY c.id`,[publicStates])).rows;
  const filters = ['kind','state'];
  // category accepts one key or a comma list (an illustrated island groups several server categories, Phase 08).
  const categoryList = query.get('category')?.split(',').map(v=>v.trim()).filter(Boolean) ?? [];
  const q = query.get('q')?.trim().toLowerCase();
  const region = query.get('region')?.trim();
  const channel = query.get('channel');
  const premier = query.get('premier');
  const day=query.get('day'), minStamps=query.get('minStamps'), eligibility=query.get('eligibility'), sticker=query.get('sticker');
  const window = query.get('window');
  const sort = query.get('sort');
  const lat = query.get('lat'), lng = query.get('lng');
  const coordinate = lat !== null && lng !== null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) &&
    Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180 ? {latitude:Number(lat),longitude:Number(lng)} : null;
  const kst = iso => new Date(Date.parse(iso)+9*3600000).toISOString().slice(0,10);
  const remaining = c => Date.parse(c.recruit_end)-Date.parse(now);
  const result = rows.filter(c =>
    filters.every(key => !query.get(key) || query.get(key) === c[key]) &&
    (!categoryList.length || categoryList.includes(c.category)) &&
    (!day || c.kind==='visit' && /^[0-6]$/.test(day) && !c.details.visit.excludedDays.includes(Number(day))) &&
    (!minStamps || c.stamps>=Number(minStamps)) &&
    (!premier || (premier==='all' ? !!c.details.premierChannel : c.details.premierChannel===premier)) &&
    (!eligibility || eligibility==='newcomer'&&!c.details.premierChannel&&c.details.eligibility.length===0 ||
      eligibility==='specified'&&(c.details.premierChannel||c.details.eligibility.length>0)) &&
    (!sticker || c.sticker_id===sticker) &&
    (!channel || (c.details.premierChannel ? c.details.premierChannel===channel : c.channels.includes(channel))) &&
    (!region || c.details.region?.includes(region)) &&
    (!q || [c.title,c.details.brand,c.details.offer,c.details.region].join(' ').toLowerCase().includes(q)) &&
    (!window || window === 'new' && c.published_at && Date.parse(c.published_at)<=Date.parse(now) && Date.parse(now)-Date.parse(c.published_at) <= 7*86400000 ||
      window === 'today' && c.state === 'open' && kst(c.recruit_end) === kst(now) ||
      window === 'soon' && c.state === 'open' && remaining(c)>0 && remaining(c)<=72*3600000)
  ).map(c=>({...c,distanceKm:coordinate && c.mapEligible && c.details.visit ? distance(coordinate,c.details.visit) : null}));
  const compare = {
    deadline:(a,b)=>Date.parse(a.recruit_end)-Date.parse(b.recruit_end),
    start:(a,b)=>Date.parse(a.recruit_start)-Date.parse(b.recruit_start),
    popular:(a,b)=>b.applicants-a.applicants, stamps:(a,b)=>b.stamps-a.stamps,
    distance:(a,b)=>(a.distanceKm??Infinity)-(b.distanceKm??Infinity),
  };
  const order=Object.hasOwn(compare,sort)?compare[sort]:((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at));
  return result.sort((a,b)=>order(a,b)||a.id.localeCompare(b.id)).map(c=>({...c,
    endingSoon:c.state==='open'&&remaining(c)>0&&remaining(c)<=72*3600000,
    newlyListed:!!c.published_at&&Date.parse(c.published_at)<=Date.parse(now)&&Date.parse(now)-Date.parse(c.published_at)<=7*86400000
  }));
}
export function applicationAllowed(tx,c){
  return c.free_recruitment?canApplyFree(tx,c):canApply(tx,c);
}
export async function publicDetail(tx,id,actor) {
  const c = await getCampaign(tx,id);
  requireThat(publicStates.includes(c.state),'체험단을 찾을 수 없어요.',404,'NOT_FOUND');
  const applicants = (await tx.query("SELECT count(*)::int AS n FROM applications WHERE campaign_id=$1 AND status<>'cancelled'",[id])).rows[0].n;
  const application = actor?.role === 'reviewer' ? (await tx.query('SELECT id,status FROM applications WHERE campaign_id=$1 AND reviewer_id=$2',[id,actor.id])).rows[0] : null;
  let applicationBlock,sharing;
  if(tx.vault&&actor?.role==='reviewer'&&!application&&c.state==='open'){
    if(await paused(tx,'recruitment')||!await applicationAllowed(tx,c))applicationBlock='현재 이 공고는 신규 신청을 받지 않아요.';
    else if((await tx.query('SELECT activity_restricted FROM reviewer_profiles WHERE account_id=$1',[actor.id])).rows[0]?.activity_restricted)
      applicationBlock='현재 새 체험단 신청이 제한돼 있어요. 운영자에게 문의해 주세요.';
  }
  if(actor?.role==='reviewer'&&!application&&c.state==='open'&&!applicationBlock&&needsSharing(tx,c)){
    sharing=await sharingNotice(tx,c);
    if(!sharing)applicationBlock='이 공고의 신청 정보 제공 안내를 검토하고 있어요. 검토 후 신청할 수 있어요.';
  }
  return {...c,related:await relatedFor(tx,c,publicStates),applicants,application,applicationBlock,sharing,...(tx.vault?await disclosure(tx,c):{})};
}
