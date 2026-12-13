import {audit} from '../records.mjs';
import {requireThat} from '../validation.mjs';
import {forbidden} from '../auth/security.mjs';

export const rows=async(tx,sql,args)=>(await tx.query(sql,args)).rows;
export const secure=tx=>requireThat(tx.vault,'인증된 회원 환경에서 이용해 주세요.',403,'AUTH_REQUIRED');
export function owner(tx,actor){
  secure(tx);
  forbidden(actor.role==='business'&&tx.member.owner);
  return actor.organization_id;
}
export function version(row,b){
  requireThat((row?.version??0)===b.version,'다른 변경이 있어요. 새로고침해 주세요.',409,'VERSION_CONFLICT');
}
export async function access(tx,id,target,purpose,outcome='success'){
  if(!tx.requestId)return;
  await tx.query('INSERT INTO sensitive_access(request_id,actor_id,target,purpose,outcome) VALUES($1,$2,$3,$4,$5)',
    [tx.requestId,id,target,purpose,outcome]);
  await audit(tx,id,null,'privacy.access',target,purpose,{requestId:tx.requestId,outcome});
}
export const seal=(tx,key,value)=>tx.vault.encrypt(key,JSON.stringify(value));
export const open=(tx,key,value)=>value?JSON.parse(tx.vault.decrypt(key,value)):null;
