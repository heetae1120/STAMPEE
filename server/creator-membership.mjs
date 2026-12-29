import { randomBytes, randomUUID } from 'node:crypto';
import { normalizeMedia } from '../app/data/creator-media.ts';
import { mediaNames, membershipTiers, monthlyGoal, scoreLimit } from '../app/data/creator-tiers.ts';
import { choice, requireThat, text, uuid } from './validation.mjs';
import { reviewer } from './campaigns.mjs';
import { requirePermission } from './admin-permissions.mjs';
import { audit, one } from './records.mjs';

const media = Object.keys(mediaNames);
const kst = now => new Date(Date.parse(now)+9*3600000).toISOString().slice(0,10);
const monthOf = day => day.slice(0,7);
function shift(month,n){
  const d=new Date(month+'-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth()+n);
  return d.toISOString().slice(0,7);
}
export function tierFor(completed){
  const score=Math.min(scoreLimit,Math.max(0,completed));
  const index=membershipTiers.findLastIndex(t=>t.min<=score);
  const next=membershipTiers[index+1];
  return {name:membershipTiers[index].name,score,next:next?{name:next.name,remaining:next.min-score}:null};
}
function registered(links,channel,url){
  return links?.some(link=>link.type===channel&&normalizeMedia(channel,link.url)?.url===url);
}
// The editor accepts only profile fields. Private membership data can be written
// only under a profile row lock. A disconnected link cannot regain an old grant.
export async function retainMembership(tx,id,links){
  const row=(await tx.query("SELECT preferences->'_creator' AS state FROM reviewer_profiles WHERE account_id=$1 FOR UPDATE",[id])).rows[0];
  if(!row?.state)return {};
  const state=row.state;
  const keep=[];
  for(const grant of state.premier??[]){
    if(registered(links,grant.channel,grant.url))keep.push(grant);
    else await audit(tx,id,null,'premier.disconnect',grant.id,'등록 미디어 변경',{channel:grant.channel,previous:grant.status});
  }
  return {_creator:{...state,premier:keep}};
}
async function load(tx,id,lock=''){
  const row=(await tx.query('SELECT preferences,activity_restricted FROM reviewer_profiles WHERE account_id=$1 '+lock,[id])).rows[0];
  return {state:row?.preferences?._creator??{},links:row?.preferences?.links??[],restricted:!!row?.activity_restricted};
}
async function write(tx,id,state){
  await one(tx,`UPDATE reviewer_profiles SET preferences=jsonb_set(preferences,'{_creator}',$2::jsonb)
    WHERE account_id=$1 RETURNING account_id`,[id,JSON.stringify(state)]);
}
function currentGrants({state,links}){
  return (state.premier??[]).filter(g=>registered(links,g.channel,g.url));
}
async function membership({tx,actor,now}){
  reviewer(actor);
  const today=kst(now),month=monthOf(today),previous=shift(month,-1);
  const profile=await load(tx,actor.id);
  const counts=await one(tx,`WITH activity AS (
    SELECT to_char(a.created_at AT TIME ZONE 'Asia/Seoul','YYYY-MM') AS applied,
      CASE WHEN r.status='approved' AND o.state='completed'
        THEN to_char(coalesce(d.created_at,o.completed_at,o.updated_at) AT TIME ZONE 'Asia/Seoul','YYYY-MM') END AS finished
    FROM applications a JOIN campaigns c ON c.id=a.campaign_id
    LEFT JOIN operations o ON o.application_id=a.id LEFT JOIN reviews r ON r.application_id=a.id
    LEFT JOIN review_decisions d ON d.review_id=r.id AND d.revision=r.revision
    WHERE a.reviewer_id=$1 AND a.status<>'cancelled' AND c.state<>'cancelled'
      AND NOT EXISTS (SELECT 1 FROM audit_events e WHERE e.campaign_id=c.id AND e.action='campaign.state' AND e.changes->>'to'='cancelled'))
    SELECT count(*) FILTER (WHERE applied=$2)::int AS applications,
      count(*) FILTER (WHERE finished=$3)::int AS previous,
      count(*) FILTER (WHERE finished=$2)::int AS completed FROM activity`,[actor.id,month,previous]);
  const days=(profile.state.days??[]).filter(day=>monthOf(day)===month);
  return {month,previous,nextMonth:shift(month,1),current:tierFor(counts.previous),projected:tierFor(counts.completed),
    attendance:days.length,checked:days.includes(today),applications:counts.applications,goals:monthlyGoal,
    premier:currentGrants(profile)};
}
async function checkIn({tx,actor,now}){
  reviewer(actor);
  const today=kst(now);
  await tx.query('INSERT INTO reviewer_profiles(account_id) VALUES($1) ON CONFLICT DO NOTHING',[actor.id]);
  const {state}=await load(tx,actor.id,'FOR UPDATE');
  const days=(state.days??[]).filter(day=>monthOf(day)===monthOf(today));
  if(!days.includes(today)){
    days.push(today);
    await write(tx,actor.id,{...state,days});
  }
  return {checked:true,attendance:days.length};
}
async function requestPremier({tx,actor,b,now}){
  reviewer(actor);
  const channel=choice(b.channel,'channel',media),profile=await load(tx,actor.id,'FOR UPDATE');
  requireThat(!profile.restricted,'활동 제한 중에는 심사를 신청할 수 없어요.',403,'ACTIVITY_RESTRICTED');
  const link=normalizeMedia(channel,b.url);
  requireThat(link&&registered(profile.links,channel,link.url),'먼저 내 미디어에 해당 채널을 등록해 주세요.',422,'MEDIA_REQUIRED');
  const entries=currentGrants(profile);
  requireThat(!entries.some(g=>g.channel===channel&&['approved','pending'].includes(g.status)),
    '이미 심사 중이거나 승인된 미디어입니다.',409,'PREMIER_EXISTS');
  const entry={id:randomUUID(),url:link.url,channel,status:'pending',requestedAt:now,
    code:'STAMPEE-'+randomBytes(6).toString('hex').toUpperCase()};
  await write(tx,actor.id,{...profile.state,premier:[...entries.filter(g=>g.channel!==channel),entry]});
  await audit(tx,actor.id,null,'premier.request',entry.id,'프리미어 심사 신청',{channel});
  return entry;
}
export async function requirePremier(tx,actor,channel){
  reviewer(actor);
  const profile=await load(tx,actor.id,'FOR SHARE');
  const entry=currentGrants(profile).find(g=>g.channel===channel&&g.status==='approved');
  requireThat(entry&&!profile.restricted,'이 미디어의 프리미어 승인이 필요해요.',403,'PREMIER_REQUIRED');
  return entry.url;
}
const entriesSql=`FROM reviewer_profiles p
  CROSS JOIN LATERAL jsonb_array_elements(p.preferences->'_creator'->'premier') AS grants(g)
  JOIN accounts a ON a.id=p.account_id`;
async function queue({tx,actor,query}){
  requirePermission(actor,'reviewer.policy');
  const status=choice(query.get('status')??'pending','status',['pending','approved','rejected','revoked']);
  const page=Number(query.get('page')??1);
  requireThat(Number.isInteger(page)&&page>=1&&page<100000,'올바른 페이지를 선택해 주세요.',422);
  const {rows}=await tx.query(`SELECT a.nickname,g AS entry ${entriesSql}
    WHERE g->>'status'=$1 ORDER BY g->>'requestedAt',g->>'id' LIMIT 26 OFFSET $2`,[status,(page-1)*25]);
  return {page,hasMore:rows.length>25,rows:rows.slice(0,25).map(({nickname,entry})=>({nickname,...entry}))};
}
async function decide({tx,actor,m,b,now}){
  requirePermission(actor,'reviewer.policy');
  const id=uuid(m[1]),status=choice(b.status,'status',['approved','rejected','revoked']);
  const reason=text(b.reason,'reason',300);
  // Serialize grants to the same public URL across reviewers.
  if(status==='approved')await one(tx,'SELECT id FROM reviewer_policy WHERE id=true FOR UPDATE');
  const owner=await one(tx,`SELECT p.account_id ${entriesSql} WHERE g->>'id'=$1`,[id]);
  const profile=await load(tx,owner.account_id,'FOR UPDATE');
  const entries=currentGrants(profile);
  const entry=entries.find(g=>g.id===id);
  requireThat(entry&&entry.status===(status==='revoked'?'approved':'pending'),'심사 상태가 바뀌었어요. 새로고침해 주세요.',409,'PREMIER_CHANGED');
  if(status==='approved'){
    requireThat(b.verified===true,'채널의 확인 문구를 대조해 주세요.',422,'CHECK_REQUIRED');
    requireThat(!profile.restricted,'신청 제한 중인 회원입니다.',403,'ACTIVITY_RESTRICTED');
    const other=await tx.query(`SELECT 1 ${entriesSql} WHERE g->>'status'='approved' AND g->>'url'=$1 AND p.account_id<>$2 LIMIT 1`,[entry.url,owner.account_id]);
    requireThat(!other.rows.length,'다른 회원에게 이미 승인된 채널입니다.',409,'PREMIER_DUPLICATE');
  }
  delete entry.code;
  Object.assign(entry,{status,reason,decidedAt:now});
  await write(tx,owner.account_id,{...profile.state,premier:entries});
  await audit(tx,actor.id,null,'premier.'+status,id,'프리미어 심사 처리',{channel:entry.channel,status});
  return entry;
}
export function registerCreatorRoutes(route){
  route('GET',/^\/reviewer\/membership$/,membership);
  route('POST',/^\/reviewer\/membership\/attendance$/,checkIn);
  route('POST',/^\/reviewer\/membership\/premier$/,requestPremier);
  route('GET',/^\/admin\/reviewer-premier$/,queue);
  route('PATCH',/^\/admin\/reviewer-premier\/([^/]+)$/,decide);
}
