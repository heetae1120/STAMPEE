import {linkScope} from '../related.mjs';
import {publicPost} from '../../app/data/related.ts';
import {trading} from '../commerce/gateway.mjs';
import {choice,text,uuid,yes,requireThat} from '../validation.mjs';
import {one} from '../records.mjs';
import {forbidden,oneRow} from '../auth/security.mjs';
import {access,secure,rows,open} from './common.mjs';
import {catalog,channelRules} from './policies.mjs';

export const checks=['benefit','eligibility','dates','mission','disclosure','compensation','industry','misleading','reuse'];
export async function entitlement(tx,org){
  const row=await one(tx,`SELECT o.state='verified' AND c.state='verified'
    AND EXISTS(SELECT FROM members m WHERE m.account_id=o.owner_id AND m.status='ACTIVE') AS verified
    FROM organization_checks o LEFT JOIN verification_cases c USING(organization_id) WHERE o.organization_id=$1 FOR SHARE OF o`,[org]);
  const live=!!row.verified&&tx.mode==='production'&&trading(tx.mode,tx.gateway);
  return {verified:!!row.verified,canPurchase:live,paidPublication:live,canRunTest:!!row.verified&&(tx.mode==='test'||tx.mode==='staging'&&tx.gateway?.mode==='TEST')};
}
export const publicationAllowed=gate=>gate.canRunTest||gate.paidPublication;
export async function permittedChannels(tx,channels){
  const rules=(await channelRules(tx)).filter(r=>channels.includes(r.channel));
  return rules.length===channels.length&&rules.every(r=>r.enabled&&r.mission_type==='experience')?rules:null;
}
// Both publication paths must match the approved revision and the current directory.
export async function reviewedListing(tx,c,revision){
 if(!c.brand_id)return null;
 const terms=await oneRow(tx,'SELECT * FROM campaign_terms WHERE campaign_id=$1 AND campaign_version=$2',[c.id,revision]);
 if(!terms||!await permittedChannels(tx,c.channels))return null;
 const brand=await oneRow(tx,'SELECT * FROM brands WHERE organization_id=$1 AND id=$2 FOR SHARE',[c.organization_id,c.brand_id]);
 if(!brand||brand.profile.name!==c.details.brand)return null;
 if(c.kind==='visit'){
   const venue=await oneRow(tx,'SELECT * FROM venues WHERE organization_id=$1 AND brand_id=$2 AND id=$3 FOR SHARE',[c.organization_id,c.brand_id,c.venue_id]);
   if(!venue?.verified||venue.profile.name!==c.details.venue||venue.profile.address!==c.details.visit.address)return null;
 }
 return terms;
}
export async function assertCampaign(tx,c,next,actor,b){
  if(!tx.vault)return;
  const gate=await entitlement(tx,c.organization_id);
  forbidden(gate.verified);
  if(['scheduled','open'].includes(next))requireThat(publicationAllowed(gate),'유료 모집 권리가 없습니다.',403,'NO_ENTITLEMENT');
  const rules=await permittedChannels(tx,c.channels);
  requireThat(rules,
    '채널별 허용 미션을 확인하세요.',422,'CHANNEL');
  if(next==='approved'){
    requireThat(checks.every(k=>b.checks?.[k]===true),'검토 항목을 전부 확인하세요.',422,'REVIEW_CHECKS');
    const docs=(await catalog(tx)).map(({policy,version})=>({policy,version}));
    await tx.query('INSERT INTO campaign_terms VALUES($1,$2,$3,$4,$5,$6,now())',
      [c.id,c.version,JSON.stringify(docs),JSON.stringify(rules),checks,actor.id]);
  }
}
export async function disclosure(tx,c){
  const snap=await oneRow(tx,'SELECT channels,documents FROM campaign_terms WHERE campaign_id=$1 ORDER BY campaign_version DESC LIMIT 1',[c.id]);
  return {guides:snap?.channels??[],terms:snap?.documents??[]};
}
export async function usage({tx,actor,b,m}){
  secure(tx);
  const row=await one(tx,`SELECT r.*,a.campaign_id,s.content FROM reviews r JOIN applications a ON a.id=r.application_id
    JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
    WHERE r.id=$1 AND a.reviewer_id=$2 AND r.status='approved' FOR UPDATE OF r`,[uuid(m[1]),actor.id]);
  const grant=yes(b.allowed,'allowed');
  if (grant && b.scope==='campaign-link') {
    requireThat(b.agree===true && publicPost(row.content.url),'공개 게시물 링크와 공개 동의를 확인하세요.',422);
    b={...b,...linkScope};
  } else if (grant) {
    requireThat(String(b.purpose??'').trim()!==linkScope.purpose,'리뷰 공개 전용 동의를 이용하세요.',422);
  }
  if(grant)forbidden(!tx.member.pending.length);
  if(grant)requireThat(typeof b.expires==='string'&&Date.parse(b.expires)>Date.now(),'미래 종료일을 선택하세요.',422);
  await tx.query(`INSERT INTO usage_events(review_id,revision,author_id,campaign_id,allowed,purpose,channel,expires_at,conditions)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[row.id,row.revision,actor.id,row.campaign_id,grant,
      grant?text(b.purpose,'purpose',300):null,grant?text(b.channel,'channel',100):null,grant?new Date(b.expires):null,
      grant?text(b.conditions,'conditions',500):null]);
  await access(tx,actor.id,row.id,grant?'usage.allow':'usage.withdraw');
  return {ok:true};
}
export async function licenses(tx,id){
  return rows(tx,`SELECT r.id,r.revision,c.title,s.content->>'url' AS url,
    coalesce(e.allowed AND e.expires_at>now(),false) AS allowed,e.purpose,e.channel,e.expires_at,e.conditions
    FROM reviews r JOIN applications a ON a.id=r.application_id JOIN campaigns c ON c.id=a.campaign_id
    JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
    LEFT JOIN LATERAL(SELECT * FROM usage_events WHERE review_id=r.id AND revision=r.revision ORDER BY id DESC LIMIT 1)e ON true
    WHERE a.reviewer_id=$1 AND r.status='approved'`,[id]);
}
export async function shipping({tx,actor,m,b}){
  secure(tx);
  forbidden(actor.role==='business'||actor.role==='admin');
  const target=uuid(m[1]);
  if(actor.role==='business')forbidden((await entitlement(tx,actor.organization_id)).verified);
  const row=await one(tx,`SELECT o.shipping FROM applications a JOIN campaigns c ON c.id=a.campaign_id JOIN operations o ON o.application_id=a.id
    WHERE a.id=$1 AND a.status='selected' AND c.kind='delivery' AND c.state='experiencing' AND o.state IN ('pending','preparing','shipped')
    AND ($2 OR c.organization_id=$3) AND o.shipping IS NOT NULL`,[target,actor.role==='admin',actor.organization_id]);
  choice(b.reason,'reason',['delivery','delivery_issue']);
  await access(tx,actor.id,target,'shipping.'+b.reason);
  return open(tx,'shipping:'+target,row.shipping.encrypted);
}
