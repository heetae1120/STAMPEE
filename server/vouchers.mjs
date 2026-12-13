import {reviewer} from './campaigns.mjs';
import {requirePermission} from './admin-permissions.mjs';
import {requireThat,text,uuid} from './validation.mjs';
import {one,audit} from './records.mjs';
import {secure} from './compliance/common.mjs';

export async function issueVoucher(tx,id,value){
  secure(tx);
  const code=text(value,'voucher',96).toUpperCase();
  requireThat(/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(code)&&code.replaceAll('-','').length>=8,
    '쿠폰 번호를 확인해 주세요.',422,'VOUCHER');
  const fingerprint=tx.vault.fingerprint('voucher:'+code.replaceAll('-',''));
  const saved=await tx.query(`INSERT INTO reward_vouchers(redemption_id,fingerprint,ciphertext)
    VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING redemption_id`,[id,fingerprint,tx.vault.encrypt('voucher:'+id,code)]);
  requireThat(saved.rows.length,'이미 등록된 쿠폰입니다.',409,'DUPLICATE');
}

export async function revealVoucher({tx,actor,m}){
  secure(tx);reviewer(actor);
  const id=uuid(m[1]);
  const v=await one(tx,`SELECT ciphertext FROM reward_vouchers v JOIN reward_redemptions r ON r.id=v.redemption_id
    WHERE r.id=$1 AND r.account_id=$2 AND r.status='fulfilled' AND v.used_at IS NULL FOR UPDATE OF v`,[id,actor.id]);
  await audit(tx,actor.id,null,'voucher.view',id,'지급 쿠폰 확인');
  return {code:tx.vault.decrypt('voucher:'+id,v.ciphertext)};
}

export async function markUsed({tx,actor,m}){
  secure(tx);requirePermission(actor,'reward.fulfill');
  const id=uuid(m[1]);
  const result=await tx.query(`UPDATE reward_vouchers v SET used_at=now(),used_by=$2 FROM reward_redemptions r
    WHERE v.redemption_id=$1 AND r.id=v.redemption_id AND r.status='fulfilled' AND v.used_at IS NULL RETURNING v.used_at`,[id,actor.id]);
  requireThat(result.rows.length,'사용 상태를 확인해 주세요.',409,'INVALID_STATE');
  await audit(tx,actor.id,null,'voucher.used',id,'공급처 사용 확인');
  return result.rows[0];
}
