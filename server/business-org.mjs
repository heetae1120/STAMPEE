
import { admin } from './campaigns.mjs';
import { one, audit, notify } from './records.mjs';
import { text, https, uuid, yes, requireThat, invalid, validateStorePoint } from './validation.mjs';

export function business(actor) {
  requireThat(actor?.role === 'business' && actor.organization_id,'사업자 개발 계정이 필요해요.',403,'FORBIDDEN');
  return actor.organization_id;
}
const table = kind => kind === 'brands' ? 'brands' : 'venues';
export function orgRecord(tx, kind, org, id, lock=false) {
  return one(tx,'SELECT * FROM '+table(kind)+' WHERE id=$1 AND organization_id=$2'+(lock?' FOR UPDATE':''),[uuid(id),org]);
}
export async function getDirectory(tx,actor,kind) {
  const org=business(actor);
  return (await tx.query('SELECT * FROM '+table(kind)+" WHERE organization_id=$1 ORDER BY profile->>'name',id",[org])).rows;
}
export async function saveDirectory(tx,actor,kind,b,id) {
  const org=business(actor);
  const old=id?await orgRecord(tx,kind,org,id,true):null;
  if(old)requireThat(b.version===old.version,'최신 정보를 불러와 주세요.',409,'VERSION_CONFLICT');
  const common={name:text(b.name,'name',100),category:text(b.category,'category',80),image:https(b.image,'image',true)};
  if(kind==='brands'){
    const profile={...common,description:text(b.description,'description',1500,false),website:https(b.website,'website',true),
      sns:https(b.sns,'sns',true),offering:text(b.offering,'offering',500,false)};
    return old ? one(tx,'UPDATE brands SET profile=$3,version=version+1 WHERE id=$1 AND organization_id=$2 RETURNING *',[id,org,profile])
      : one(tx,'INSERT INTO brands(organization_id,profile) VALUES($1,$2) RETURNING *',[org,profile]);
  }
  const brand=await orgRecord(tx,'brands',org,b.brand_id);
  if(old)requireThat(old.brand_id===brand.id,'매장의 소속 브랜드는 수정할 수 없어요.');
  const {latitude,longitude}=b;
  validateStorePoint(latitude,longitude);
  const profile={...common,address:text(b.address,'address',300),region:text(b.region,'region',80),
    phone:text(b.phone,'phone',30,false),hours:text(b.hours,'hours',150),naverUrl:https(b.naverUrl,'naverUrl',true),
    conditions:text(b.conditions,'conditions',500,false),latitude,longitude};
  return old ? one(tx,`UPDATE venues SET profile=$3,verified=false,map_approved=false,version=version+1
      WHERE id=$1 AND organization_id=$2 RETURNING *`,[id,org,profile])
    : one(tx,'INSERT INTO venues(organization_id,brand_id,profile) VALUES($1,$2,$3) RETURNING *',[org,brand.id,profile]);
}
export async function verifyVenue(tx,actor,id,b) {
  admin(actor);
  const verified=yes(b.verified,'verified'), map=yes(b.map_approved,'map_approved');
  if(map&&!verified)invalid('map_approved','매장 검증 후에 지도 노출을 승인할 수 있어요.');
  const venue=await one(tx,'SELECT * FROM venues WHERE id=$1 FOR UPDATE',[uuid(id)]);
  requireThat(b.version===venue.version,'최신 정보를 불러와 주세요.',409,'VERSION_CONFLICT');
  const reason=text(b.reason,'reason',500);
  await audit(tx,actor.id,null,'venue.verify',id,reason,{verified,map});
  const result=await one(tx,'UPDATE venues SET verified=$2,map_approved=$3,version=version+1 WHERE id=$1 RETURNING *',[id,verified,map]);
  const accounts=(await tx.query('SELECT account_id FROM memberships WHERE organization_id=$1',[venue.organization_id])).rows;
  for(const account of accounts)await notify(tx,account.account_id,'venue',id,'매장 검증 상태가 변경됐어요.');
  return result;
}
export function contacts(value){
  const email=text(value,'email',254);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))invalid('email','이메일 주소를 확인해 주세요.');
  return email;
}
