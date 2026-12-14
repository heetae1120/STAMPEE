import { reviewer } from './campaigns.mjs';
import { one } from './records.mjs';
import { text, https, list, choice, integer, yes, invalid } from './validation.mjs';

export const reviewerCategories=['restaurant','cafe','beauty','culture','experience','offline','living','home','electronics','food','fashion','other'];
export const reviewerKinds=['visit','delivery','editorial'];
export const reviewerChannels=['blog','instagram','youtube','shortform','other'];
export const defaultProfile={avatar:'',bio:'',region:'',categories:[],kinds:[],channels:[],weekdays:[],links:[],share:false};
const selects=(value,key,options)=>list(value,key,(item,field)=>choice(item,field,options),options.length);
export async function ownProfile(tx,actor){
  reviewer(actor);
  const row=(await tx.query('SELECT preferences,muted_groups,activity_restricted FROM reviewer_profiles WHERE account_id=$1',[actor.id])).rows[0];
  return {...defaultProfile,...row?.preferences,nickname:actor.nickname,muted:row?.muted_groups??[],restricted:row?.activity_restricted??false};
}
export async function saveProfile(tx,actor,b){
  reviewer(actor);
  const nickname=text(b.nickname,'nickname',40);
  const links=list(b.links,'links',(row)=>{
    if(!row||typeof row!=='object')invalid('links');
    return {type:choice(row.type,'type',reviewerChannels),name:text(row.name,'name',80),url:https(row.url,'url')};
  },8);
  if(new Set(links.map(link=>link.url)).size!==links.length)invalid('links','이미 등록된 채널 주소예요.');
  const preferences={avatar:https(b.avatar,'avatar',true),bio:text(b.bio,'bio',500,false),region:text(b.region,'region',80,false),
    categories:selects(b.categories,'categories',reviewerCategories),kinds:selects(b.kinds,'kinds',reviewerKinds),
    channels:selects(b.channels,'channels',reviewerChannels),weekdays:list(b.weekdays,'weekdays',(day,field)=>integer(day,field,0,6),7),
    links,share:yes(b.share,'share')};
  await tx.query('UPDATE accounts SET nickname=$2 WHERE id=$1',[actor.id,nickname]);
  await tx.query(`INSERT INTO reviewer_profiles(account_id,preferences) VALUES($1,$2)
    ON CONFLICT(account_id) DO UPDATE SET preferences=excluded.preferences`,[actor.id,preferences]);
  return {...preferences,nickname};
}
export async function ownApplication(tx,actor,id,lock=false){
  reviewer(actor);
  return one(tx,`SELECT a.*,c.state AS campaign_state,c.kind,c.details,c.review_due,c.experience_start,c.experience_end,o.state AS experience_state,
    r.status AS review_status FROM applications a JOIN campaigns c ON c.id=a.campaign_id LEFT JOIN operations o ON o.application_id=a.id
    LEFT JOIN reviews r ON r.application_id=a.id WHERE a.id=$1 AND a.reviewer_id=$2${lock?' FOR UPDATE OF a':''}`,[id,actor.id]);
}
export async function reviewerRestriction(tx,id){
  const row=(await tx.query('SELECT activity_restricted FROM reviewer_profiles WHERE account_id=$1',[id])).rows[0];
  return row?.activity_restricted===true;
}
