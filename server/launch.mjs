import {authMailHealth,invitationIssues} from './beta-readiness.mjs';
import {workerPulse} from './worker-safety.mjs';
import {authorized,paymentApproved,reviewedVersions} from './activation.mjs';
import {can,requirePermission} from './admin-permissions.mjs';
import {SETTINGS,updateSetting} from './admin-content.mjs';
import {secure,rows} from './compliance/common.mjs';
import {signupReview} from './compliance/policies.mjs';
import {decisions} from './decisions.mjs';
import {changeGrant,localBeta} from './local-beta.mjs';
import {audit} from './records.mjs';
import {choice,requireThat} from './validation.mjs';

// Fixed stop direction. Resumption requires a separate review of each versioned setting.
export const halted=Object.freeze({
  'pause.signup':true,'pause.recruitment':true,'pause.orders':true,'pause.payment':true,
  'pause.tracking':true,'reward.redemption_enabled':false,'pause.maintenance':true
});
// Both the aggregate and the redacted work list must use the same thresholds.
export const mailAttentionWhere=`(state IN ('failed','unknown','bounced')
  OR (state='sending' AND changed_at<now()-interval '5 minutes')
  OR (state='queued' AND due_at<now()-interval '10 minutes'))`;
const reasons={service:'서비스 장애',security:'보안 점검',integrity:'원장·거래 대조',drill:'중지 훈련'};
const owner=actor=>can(actor,'settings.manage')&&actor.adminRoles.includes('SUPER_ADMIN');
async function controls(tx,lock=false){
  const result=await rows(tx,`SELECT key,value,version FROM platform_settings
    WHERE key=ANY($1::text[]) ORDER BY key ${lock?'FOR UPDATE':''}`,[Object.keys(halted)]);
  const controlsValid=result.length===Object.keys(halted).length&&result.every(r=>typeof r.value==='boolean');
  const versions=Object.fromEntries(result.map(r=>[r.key,r.version]));
  const switches=Object.keys(halted).map(key=>{
    const row=result.find(r=>r.key===key);
    const label=key==='reward.redemption_enabled'?'리워드 교환 중지':SETTINGS[key].label;
    return {key,label,valid:typeof row?.value==='boolean',applied:row?.value===halted[key]};
  });
  return {controlsValid,versions,switches,stopped:controlsValid&&switches.every(s=>s.applied)};
}

// Operational observations cannot authorize activation or serve as backup evidence.
export async function launchStatus(tx,actor){
  const c=tx.runtime;
  const [signals]=await rows(tx,`SELECT
    EXISTS(SELECT 1 FROM runtime_environment WHERE mode=$1) AS binding,
    EXISTS(SELECT 1 FROM members m JOIN admin_role_assignments a USING(account_id)
      WHERE m.status='ACTIVE' AND m.role='admin' AND a.role_id='SUPER_ADMIN'
      AND m.factor IS NOT NULL AND m.enrolled_at IS NOT NULL) AS "ownerMfa",
    (SELECT count(*)::int FROM background_jobs WHERE status='failed') AS failed,
    (SELECT count(*)::int FROM background_jobs WHERE status='pending'
      AND run_at<now()-interval '10 minutes' AND (lease_until IS NULL OR lease_until<=now())) AS overdue,
    (SELECT count(*)::int FROM transaction_mail WHERE environment=$1 AND
      ${mailAttentionWhere}) AS "mailIssues"`,[c.mode]);
  const pulse=await workerPulse(tx);
  const policies=await signupReview(tx,reviewedVersions(c));
  const list=await decisions(tx);
  const beta=localBeta(c)||!!c.privateBeta;
  const grants=beta?(await rows(tx,`SELECT count(*)::int AS n FROM auth_links
    WHERE purpose=$1 AND expires_at>statement_timestamp()`,[c.privateBeta?'private-beta':'local-beta']))[0].n:0;
  const status={...signals,worker:pulse.state,seenAt:pulse.seen_at,...await controls(tx),policies,canStop:owner(actor),beta,grants,privateBeta:!!c.privateBeta,
    decisions:{total:list.length,approved:list.filter(x=>['approved','planned','active'].includes(x.state)).length},
    approvals:{signup:!beta&&authorized(c,'signup'),transactions:authorized(c,'transactions'),
      payment:paymentApproved(c),indexing:authorized(c,'indexing')}};
  if(!c.privateBeta)return status;
  const authMail=await authMailHealth(tx);
  const issues=invitationIssues({...status,authMail});
  if(!authorized(c,'signup'))issues.push('INVITATION_RELEASE');
  return {...status,authMail,invitation:{local:!c.hosted,issues}};
}

function requireOwner(tx,actor){
  secure(tx);
  requirePermission(actor,'settings.manage');
  requireThat(owner(actor),'최고 관리자만 처리할 수 있어요.',403,'FORBIDDEN');
}
export async function emergencyStop({tx,actor,b}){
  requireOwner(tx,actor);
  const reason=reasons[choice(b.reason,'reason',Object.keys(reasons))];
  const current=await controls(tx,true);
  requireThat(current.controlsValid,'운영 설정을 확인해 주세요.',409,'INVALID_CONTROLS');
  requireThat(current.switches.every(({key})=>b.versions?.[key]===current.versions[key]),
    '설정이 변경됐어요. 상태를 다시 확인해 주세요.',409,'VERSION_CONFLICT');
  const changes=current.switches.filter(s=>!s.applied);
  for(const {key} of changes)await updateSetting(tx,actor,key,{
    value:halted[key],version:current.versions[key],reason
  });
  if(changes.length)await audit(tx,actor.id,null,'operations.stop','intake',reason,{keys:changes.map(s=>s.key)});
  return {changed:changes.length};
}
export async function betaGrant({tx,actor,b}){
  requireOwner(tx,actor);
  return changeGrant(tx,actor,b,async()=>{
    const {invitation}=await launchStatus(tx,actor);
    return invitation?.issues.length===0;
  });
}
