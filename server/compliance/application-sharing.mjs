// Production free applications use a distinct, versioned notice. Only the
// public brand label is exposed. No certificate or private contact data.
import {currentPolicy,reviewedPublication} from './policies.mjs';
import {requireThat} from '../validation.mjs';

export function needsSharing(tx,c){
  return c.free_recruitment && (tx.mode==='production'||tx.runtime?.publicSocial===true);
}

export async function sharingNotice(tx,c){
  const policy=await currentPolicy(tx,'sharing');
  if(!policy.body?.trim()||policy.audience!=='all'||/^(draft|dev|test)/i.test(policy.version)||
      !await reviewedPublication(tx,'sharing',policy.version))return null;
  const row=(await tx.query(`SELECT revision FROM verification_cases
    WHERE organization_id=$1 AND state='verified' FOR SHARE`,[c.organization_id])).rows[0];
  if(!row||!c.details?.brand||!c.brand_id)return null;
  return {recipient:c.details.brand,body:policy.body,version:policy.version,
    receipt:[c.id,c.version,c.organization_id,c.brand_id,row.revision,policy.version].join(':')};
}

export async function recordSharing(tx,c,b){
  if(!needsSharing(tx,c))return;
  requireThat(b.share===true,'신청 정보 제공 안내를 확인하고 동의해 주세요.',422,'SHARING_REQUIRED');
  // Serialize against a publication while recording the receipt on application.apply.
  await tx.exec('LOCK TABLE policy_versions IN SHARE MODE');
  const shown=await sharingNotice(tx,c);
  requireThat(shown&&shown.receipt===b.sharingReceipt,
    '신청 정보 제공 안내가 변경됐어요. 새로고침한 뒤 다시 확인해 주세요.',409,'SHARING_CHANGED');
  return {sharing:{policy:'sharing',version:shown.version,receipt:shown.receipt,accepted:true}};
}
