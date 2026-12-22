import {reviewer} from './campaigns.mjs';
import {requirePermission} from './admin-permissions.mjs';
import {requireThat,text,uuid} from './validation.mjs';
import {one,audit,notify} from './records.mjs';
import {secure} from './compliance/common.mjs';

function voucherCode(tx,value){
  const code=text(value,'voucher',96).toUpperCase();
  requireThat(/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(code)&&code.replaceAll('-','').length>=8,
    '쿠폰 번호를 확인해 주세요.',422,'VOUCHER');
  return {code,fingerprint:tx.vault.fingerprint('voucher:'+code.replaceAll('-',''))};
}
export async function checkVoucherReplay(tx,id,value,until){
  secure(tx);
  const {fingerprint}=voucherCode(tx,value);
  const v=await one(tx,'SELECT fingerprint,expires_on::text FROM reward_vouchers WHERE redemption_id=$1',[id]);
  requireThat(fingerprint===v.fingerprint&&(until||null)===v.expires_on,
    '이미 다른 내용으로 처리된 교환이에요.',409,'IDEMPOTENCY_MISMATCH');
}
export async function issueVoucher(tx,id,value,until){
  const expires=until||null;
  const valid=typeof expires==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(expires)&&Number.isFinite(Date.parse(expires))&&
    new Date(expires).toISOString().startsWith(expires)&&expires>=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  requireThat(valid||expires===null&&tx.mode==='test','공급처의 쿠폰 유효기간을 확인하세요.',422,'EXPIRY');
  secure(tx);
  const {code,fingerprint}=voucherCode(tx,value);
  const saved=await tx.query(`INSERT INTO reward_vouchers(redemption_id,fingerprint,ciphertext,expires_on)
    VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING redemption_id`,[id,fingerprint,tx.vault.encrypt('voucher:'+id,code),expires]);
  requireThat(saved.rows.length,'이미 등록된 쿠폰입니다.',409,'DUPLICATE');
}

export async function revealVoucher({tx,actor,m}){
  secure(tx);reviewer(actor);
  const id=uuid(m[1]);
  const v=await one(tx,`SELECT ciphertext,
    CASE WHEN r.item_version IS NOT NULL THEN r.id::text ELSE
      COALESCE((SELECT target FROM audit_events WHERE action='reward.fulfilled'
        AND lower(target)=r.id::text LIMIT 1),r.id::text) END AS issued_id
    FROM reward_vouchers v JOIN reward_redemptions r ON r.id=v.redemption_id
    WHERE r.id=$1 AND r.account_id=$2 AND r.status='fulfilled' AND v.used_at IS NULL AND (v.expires_on IS NULL OR v.expires_on>=(now() AT TIME ZONE 'Asia/Seoul')::date) FOR UPDATE OF v`,[id,actor.id]);
  // Older grants used the request's exact UUID spelling, preserved in the immutable audit event.
  await audit(tx,actor.id,null,'voucher.view',id.toLowerCase(),'지급 쿠폰 확인');
  return {code:tx.vault.decrypt('voucher:'+v.issued_id,v.ciphertext)};
}

export async function markUsed({tx,actor,m}){
  secure(tx);requirePermission(actor,'reward.fulfill');
  const id=uuid(m[1]).toLowerCase();
  const result=await tx.query(`UPDATE reward_vouchers v SET used_at=now(),used_by=$2 FROM reward_redemptions r
    WHERE v.redemption_id=$1 AND r.id=v.redemption_id AND r.status='fulfilled' AND v.used_at IS NULL AND (v.expires_on IS NULL OR v.expires_on>=(now() AT TIME ZONE 'Asia/Seoul')::date) RETURNING v.used_at,r.account_id`,[id,actor.id]);
  requireThat(result.rows.length,'사용 상태를 확인해 주세요.',409,'INVALID_STATE');
  await audit(tx,actor.id,null,'voucher.used',id,'공급처 사용 확인');
  await notify(tx,result.rows[0].account_id,'reward_used',id,'디지털 쿠폰 사용이 확인됐어요.','reward:'+id+':used');
  return {used_at:result.rows[0].used_at};
}
