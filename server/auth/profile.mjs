import {seal,open} from '../compliance/common.mjs';
import {forbidden,oneRow} from './security.mjs';
import {text,https,requireThat} from '../validation.mjs';

export async function brandProfile(tx,s){
  if(s.role!=='business'||!s.owner)return;
  const row=await oneRow(tx,`SELECT name,sealed FROM organizations o
    LEFT JOIN brand_profiles p ON o.id=p.organization_id WHERE o.id=$1`,[s.organization_id]);
  return {organization:row.name,...open(tx,'brand:'+s.organization_id,row.sealed)};
}

export async function updateBrand(tx,s,b){
  forbidden(s.role==='business'&&s.owner);
  const org=s.organization_id;
  const phone=text(b.phone,'phone',30,false);
  requireThat(!phone||/^[+\d][\d() -]{6,29}$/.test(phone),'연락처 형식을 확인해 주세요.',422,'PHONE');
  const profile={phone,businessType:text(b.businessType,'businessType',50,false),
    industry:text(b.industry,'industry',80,false),site:https(b.site,'site',true),
    sns:https(b.sns,'sns',true),description:text(b.description,'description',500,false)};
  await tx.query('UPDATE accounts SET nickname=$2 WHERE id=$1',[s.account_id,text(b.nickname,'nickname',40)]);
  await tx.query('UPDATE organizations SET name=$2 WHERE id=$1',[org,text(b.organization,'organization',80)]);
  await tx.query(`INSERT INTO brand_profiles(organization_id,sealed) VALUES($1,$2)
    ON CONFLICT(organization_id) DO UPDATE SET sealed=excluded.sealed,updated_at=now()`,[org,seal(tx,'brand:'+org,profile)]);
  return {ok:true};
}
