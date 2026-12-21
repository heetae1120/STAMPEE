import {randomUUID,randomBytes} from 'node:crypto';
import {address} from './auth/accounts.mjs';
import {requireThat,choice} from './validation.mjs';
import {guard} from './measurement.mjs';
import {audit} from './records.mjs';

// Keep the original loopback allowlist separate from code-bound invitations.
export function localBeta(c){
  return c.mode==='test'&&!c.hosted&&c.journey?.beta===true&&!c.journey.members&&!c.journey.mockCard;
}
function key(tx,email){
  return tx.vault.digest('local-beta:'+email);
}
export async function changeGrant(tx,actor,b,ready){
  const privateBeta=tx.runtime.privateBeta===true;
  requireThat(privateBeta||localBeta(tx.runtime),'제한 가입 실습에서만 사용할 수 있어요.',403,'BETA_DISABLED');
  const action=choice(b.action,'action',['allow','revoke']);
  const role=choice(b.role,'role',['business','reviewer']);
  const email=address(b.email);
  requireThat((tx.runtime.hosted?(action==='revoke'||tx.betaRecipient?.(email)):email.endsWith('@stampy.test'))&&email!=='owner@stampy.test','초대 대상 이메일을 확인해 주세요.',422,'EMAIL');
  const digest=key(tx,email);
  const purpose=privateBeta?'private-beta':'local-beta';
  // A new approval must recheck membership after any concurrent signup commits.
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',[digest]);
  if(action==='allow'){
    await guard(tx,'signup');
    // Recheck after waiting for the address lock. Revocation stays available
    // during an incident or after an address leaves the mail allowlist.
    if(privateBeta&&tx.runtime.hosted)
      requireThat(await ready?.(),'시스템과 메일 상태를 확인한 뒤 초대를 다시 승인하세요.',409,'BETA_NOT_READY');
    requireThat(!(await tx.query('SELECT 1 FROM members WHERE email=$1',[email])).rowCount,
      '이미 등록된 회원이에요.',409,'DUPLICATE');
    // The keyed digest is lookup-only. Never store the address in the grant or its audit event.
    const ref=randomUUID();
    const code=privateBeta?randomBytes(16).toString('hex'):undefined;
    const extra={role,ref,...(code?{proof:tx.vault.digest(code)}:{})};
    const result=await tx.query(`INSERT INTO auth_links(digest,purpose,recipient,extra,issued_at,expires_at)
      VALUES($1,$3,'local',$2,statement_timestamp(),statement_timestamp()+interval '24 hours')
      ON CONFLICT(digest) DO UPDATE SET extra=excluded.extra,issued_at=excluded.issued_at,expires_at=excluded.expires_at
      WHERE auth_links.purpose=$3 AND auth_links.expires_at<=clock_timestamp()`,[digest,extra,purpose]);
    requireThat(result.rowCount,'이미 허용한 주소예요. 기존 허용을 철회한 뒤 다시 시도하세요.',409,'DUPLICATE');
    await audit(tx,actor.id,null,'beta.allow',ref,'제한 가입 허용',{role});
    if(code)return {ok:true,code};
  }else{
    const {rows:[grant]}=await tx.query(`DELETE FROM auth_links WHERE digest=$1 AND purpose=$3
      AND extra->>'role'=$2 AND expires_at>clock_timestamp() RETURNING extra`,[digest,role,purpose]);
    requireThat(grant,'유효한 허용 내역이 없어요.',404,'NOT_FOUND');
    await audit(tx,actor.id,null,'beta.revoke',grant.extra.ref,'제한 가입 철회',{role});
  }
  return {ok:true};
}
export async function useGrant(tx,b,privateBeta=false){
  const proof=privateBeta&&typeof b.code==='string'&&/^[a-f0-9]{32}$/.test(b.code)?tx.vault.digest(b.code):null;
  const digest=key(tx,address(b.email));
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',[digest]);
  // The issuer may have held this address lock across a stop or expiry.
  // Recheck after the wait and use the DB wall clock, not transaction start.
  await guard(tx,'signup');
  const {rows:[grant]}=await tx.query(`DELETE FROM auth_links WHERE purpose=$3 AND digest=$1
    AND ($3='local-beta' OR extra->>'proof'=$4)
    AND extra->>'role'=$2 AND expires_at>clock_timestamp() RETURNING extra`,[digest,b.role,privateBeta?'private-beta':'local-beta',proof]);
  requireThat(grant&&!b.social&&!b.socialOnly,privateBeta?'초대 코드와 이메일, 회원 유형 또는 기한을 확인해 주세요.':'허용된 실습 이메일과 회원 유형을 확인해 주세요.',403,'BETA_REQUIRED');
  return grant.extra.ref;
}
