import {seal,open} from '../compliance/common.mjs';
import {forbidden,oneRow} from './security.mjs';
import {text,https,requireThat,uuid} from '../validation.mjs';

export async function brandProfile(tx,s){
  if(s.role!=='business'||!s.owner)return;
  const row=await oneRow(tx,`SELECT name,sealed,p.revision FROM organizations o
    LEFT JOIN brand_profiles p ON o.id=p.organization_id WHERE o.id=$1`,[s.organization_id]);
  return {organization:row.name,revision:row.revision,...open(tx,'brand:'+s.organization_id,row.sealed)};
}

export async function updateBrand(tx,s,b){
  forbidden(s.role==='business'&&s.owner);
  const org=s.organization_id;
  const phone=text(b.phone,'phone',30,false);
  requireThat(!phone||/^[+\d][\d() -]{6,29}$/.test(phone),'연락처 형식을 확인해 주세요.',422,'PHONE');
  const profile={phone,businessType:text(b.businessType,'businessType',50,false),
    industry:text(b.industry,'industry',80,false),site:https(b.site,'site',true),
    sns:https(b.sns,'sns',true),description:text(b.description,'description',500,false)};
  const sealed=seal(tx,'brand:'+org,profile);
  const saved=b.revision!=null
    ? await tx.query(`UPDATE brand_profiles SET sealed=$2,updated_at=now(),revision=gen_random_uuid()
        WHERE organization_id=$1 AND revision=$3 RETURNING revision`,[org,sealed,uuid(b.revision,'revision')])
    : await tx.query(`INSERT INTO brand_profiles(organization_id,sealed) VALUES($1,$2)
        ON CONFLICT(organization_id) DO NOTHING RETURNING revision`,[org,sealed]);
  requireThat(saved.rows.length,'다른 화면에서 브랜드 정보를 수정했어요. 새로고침한 뒤 다시 편집해 주세요.',409,'PROFILE_CHANGED');
  await tx.query('UPDATE accounts SET nickname=$2 WHERE id=$1',[s.account_id,text(b.nickname,'nickname',40)]);
  await tx.query('UPDATE organizations SET name=$2 WHERE id=$1',[org,text(b.organization,'organization',80)]);
  return {ok:true,revision:saved.rows[0].revision};
}
