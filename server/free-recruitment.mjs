import {entitlement,reviewedListing} from './compliance/campaigns.mjs';
import {privateBetaApproved,authorized} from './activation.mjs';
import {recruitmentPolicies} from './compliance/policies.mjs';
import {paused} from './measurement.mjs';
import {requireThat,uuid} from './validation.mjs';
import {one,audit} from './records.mjs';

export function freeEnabled(tx){
  const c=tx.runtime;
  return c?.freeRecruitment===true&&tx.gateway?.mode==='OFF'&&
    (tx.mode==='test'&&!c.hosted||tx.mode==='staging'&&c.hosted&&privateBetaApproved(c)||
      tx.mode==='production'&&c.publicSocial&&authorized(c,'evidence'));
}

// The immutable review snapshot is the only authority for a free listing.
// A scheduled opening and a new application recheck ownership and policy drift.
async function eligible(tx,c,revision){
  // Evidence suspension must stop intake, never switch a new draft to the paid path.
  if(!freeEnabled(tx)||!c.free_recruitment||(tx.runtime.hosted&&!tx.runtime.evidenceApproved)||
     await paused(tx,'maintenance')||
     !(await entitlement(tx,c.organization_id)).verified)return false;
  const terms=await reviewedListing(tx,c,revision);
  if(!terms?.actor_id)return false;
  const policies=await recruitmentPolicies(tx,tx.runtime.hosted);
  return !!policies&&policies.every(p=>terms.documents.some(doc=>
    doc.policy===p.policy&&doc.version===p.version));
}

// The stored review precedes approval (+1), owner publication (+1), and
// optionally the scheduled opening (+1). No other revision inherits approval.
export async function canOpenFree(tx,c){
  return c.state==='scheduled'&&c.free_review_version===c.version-2&&
    !await paused(tx,'recruitment')&&eligible(tx,c,c.free_review_version);
}

export async function canApplyFree(tx,c){
  return c.state==='open'&&[c.version-2,c.version-3].includes(c.free_review_version)&&
    eligible(tx,c,c.free_review_version);
}

export async function publishFree({tx,actor,m,b,now}){
  requireThat(tx.vault&&actor.role==='business'&&actor.owner,'브랜드 소유자만 공개할 수 있어요.',403,'FORBIDDEN');
  const c=await one(tx,'SELECT * FROM campaigns WHERE id=$1 AND organization_id=$2 FOR UPDATE',
    [uuid(m[1]),actor.organization_id]);
  requireThat(freeEnabled(tx)&&c.free_recruitment,'무료 모집 대상이 아니에요.',403,'NOT_FREE');
  requireThat(c.version===b.version,'최신 상태를 다시 확인해 주세요.',409,'VERSION_CONFLICT');
  requireThat(c.state==='approved'&&c.free_review_version===null,'운영자 승인 후 한 번만 공개할 수 있어요.');
  requireThat(Date.parse(now)<+new Date(c.recruit_end),'모집 기간이 끝났어요. 새 일정으로 복제해 주세요.');
  requireThat(!await paused(tx,'recruitment')&&!await paused(tx,'maintenance'),'현재 모집 접수가 중지돼 있어요.',503,'PAUSED');
  const revision=c.version-1;
  requireThat(await eligible(tx,c,revision),'사업자 인증, 검수한 브랜드·매장 정보와 운영 정책을 확인해 주세요.',403,'FREE_REVIEW');
  const next=Date.parse(now)<+new Date(c.recruit_start)?'scheduled':'open';
  await tx.query(`UPDATE campaigns SET state=$2,version=version+1,published_at=$3,free_review_version=$4 WHERE id=$1`,
    [c.id,next,now,revision]);
  await audit(tx,actor.id,c.id,'campaign.state',c.id,'무료 모집 공개 요청',{from:c.state,to:next,free:true,revision});
  return {state:next};
}
