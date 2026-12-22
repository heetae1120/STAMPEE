
import {publishFree} from './free-recruitment.mjs';
import { admin } from './campaigns.mjs';
import { one, notify } from './records.mjs';
import { business, contacts, getDirectory, saveDirectory, verifyVenue } from './business-org.mjs';
import { products, updateProduct, estimate } from './business-services.mjs';
import { contentCsv, campaignList, saveBusinessCampaign, submitForReview, cloneCampaign, campaignDetail, bookmark, candidates, businessReport } from './business-campaigns.mjs';
import { choice, requireThat, text, uuid } from './validation.mjs';

const inquiryTypes=['new_campaign','service','operation','reviewer','content','venue','report','other'];
const inquiryStates=['received','checking','answered','follow_up','closed'];

async function createInquiry(tx,actor,b,publicForm=false){
  const org=publicForm?(actor?.role==='business'?business(actor):null):business(actor);
  const kind=choice(b.kind,'kind',publicForm?['new_campaign','service','other']:inquiryTypes);
  const campaign=b.campaign_id?uuid(b.campaign_id):null;
  const application=b.application_id?uuid(b.application_id):null;
  if(campaign)await one(tx,'SELECT id FROM campaigns WHERE id=$1 AND organization_id=$2',[campaign,org]);
  if(application)await one(tx,'SELECT id FROM applications WHERE id=$1 AND campaign_id=$2',[application,campaign]);
  const contact=publicForm?{name:text(b.name,'name',100),email:contacts(b.email)}:null;
  const quote=b.estimate?await estimate(tx,b.estimate):null;
  if(quote)requireThat(b.estimateVersion===quote.version,'상품 구성이 변경됐어요. 예상 비용을 다시 계산해 주세요.',409,'VERSION_CONFLICT');
  const row=await one(tx,`INSERT INTO business_inquiries(organization_id,campaign_id,application_id,kind,subject,message,contact,estimate)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,state`,[org,campaign,application,kind,text(b.subject,'subject',120),text(b.message,'message',3000),contact,quote]);
  return row;
}
async function listInquiries(tx,actor){
  const isAdmin=actor.role==='admin', org=isAdmin?null:business(actor);
  return (await tx.query(`SELECT i.*,o.name AS organization_name,c.title AS campaign_title,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('message',r.message,'created_at',r.created_at) ORDER BY r.created_at,r.id)
      FROM business_inquiry_replies r WHERE r.inquiry_id=i.id),'[]'::jsonb) AS replies
    FROM business_inquiries i LEFT JOIN organizations o ON o.id=i.organization_id LEFT JOIN campaigns c ON c.id=i.campaign_id
    WHERE $1 OR i.organization_id=$2 ORDER BY i.created_at DESC,i.id`,[isAdmin,org])).rows;
}
async function reply(tx,actor,id,b){
  admin(actor);
  const message=text(b.message,'message',3000,false);
  const state=choice(b.state,'state',inquiryStates);
  requireThat(state!=='answered'||message,'운영자 답변을 입력해 주세요.',422,'VALIDATION');
  const row=await one(tx,'UPDATE business_inquiries SET state=$2 WHERE id=$1 RETURNING *',[uuid(id),state]);
  if(message)await tx.query('INSERT INTO business_inquiry_replies(inquiry_id,author_id,message) VALUES($1,$2,$3)',[id,actor.id,message]);
  if(row.organization_id){
    const members=(await tx.query('SELECT account_id FROM memberships WHERE organization_id=$1',[row.organization_id])).rows;
    for(const member of members)await notify(tx,member.account_id,'inquiry',id,message?'문의 답변이 등록됐어요.':'문의 처리 상태가 변경됐어요.');
  }
  return {id,state};
}
async function notices(tx,actor,now){
  const org=business(actor);
  const deadlines=(await tx.query(`SELECT id,title FROM campaigns WHERE organization_id=$1 AND state='open'
    AND recruit_end>$2::timestamptz AND recruit_end<=$2::timestamptz+interval '48 hours'`,[org,now])).rows;
  for(const c of deadlines)await notify(tx,actor.id,'deadline',c.id,c.title+' 모집 마감이 가까워요.','business-deadline:'+actor.id+':'+c.id);
  return (await tx.query('SELECT * FROM notifications WHERE account_id=$1 ORDER BY created_at DESC,id LIMIT 100',[actor.id])).rows;
}
export function registerBusinessRoutes(route){
  route('GET',/^\/services\/products$/,({tx})=>products(tx),false);
  route('POST',/^\/services\/estimate$/,({tx,b})=>estimate(tx,b),false);
  route('POST',/^\/services\/inquiries$/,({tx,actor,b})=>createInquiry(tx,actor,b,true),false);
  route('GET',/^\/business\/directory\/(brands|venues)$/,({tx,actor,m})=>getDirectory(tx,actor,m[1]));
  route('POST',/^\/business\/directory\/(brands|venues)$/,({tx,actor,m,b})=>saveDirectory(tx,actor,m[1],b));
  route('PATCH',/^\/business\/directory\/(brands|venues)\/([^/]+)$/,({tx,actor,m,b})=>saveDirectory(tx,actor,m[1],b,m[2]));
  route('GET',/^\/business\/campaigns$/,({tx,actor,query,now})=>campaignList(tx,actor,query,now));
  route('POST',/^\/business\/campaigns$/,({tx,actor,b})=>saveBusinessCampaign(tx,actor,b));
  route('GET',/^\/business\/campaigns\/([^/]+)$/,({tx,actor,m,query})=>campaignDetail(tx,actor,m[1],query));
  route('PATCH',/^\/business\/campaigns\/([^/]+)$/,({tx,actor,m,b})=>saveBusinessCampaign(tx,actor,b,m[1]));
  // Owner only. Unmapped admin requests are deliberately denied.
  route('POST',/^\/business\/campaigns\/([^/]+)\/publish-free$/,publishFree);
  route('POST',/^\/business\/campaigns\/([^/]+)\/submit$/,({tx,actor,m,b,now})=>submitForReview(tx,actor,m[1],b,now));
  route('POST',/^\/business\/campaigns\/([^/]+)\/clone$/,({tx,actor,m,b,now})=>cloneCampaign(tx,actor,m[1],b,now));
  route('POST',/^\/business\/campaigns\/([^/]+)\/candidates$/,({tx,actor,m,b})=>candidates(tx,actor,m[1],b));
  route('POST',/^\/business\/applicants\/([^/]+)\/bookmark$/,({tx,actor,m,b})=>bookmark(tx,actor,m[1],b));
  route('GET',/^\/business\/campaigns\/([^/]+)\/content-export$/,({tx,actor,m,query})=>contentCsv(tx,actor,m[1],query));
  route('GET',/^\/business\/reports\/([^/]+)$/,({tx,actor,m,query})=>businessReport(tx,actor,m[1],query.get('format')));
  route('GET',/^\/business\/notifications$/,({tx,actor,now})=>notices(tx,actor,now));
  route('GET',/^\/business\/inquiries$/,({tx,actor})=>{business(actor);return listInquiries(tx,actor);});
  route('POST',/^\/business\/inquiries$/,({tx,actor,b})=>createInquiry(tx,actor,b));
  route('GET',/^\/business\/settings$/,async({tx,actor})=>{
    const org=business(actor);
    return (await tx.query(`SELECT o.name,coalesce(s.contact_email,'') AS contact_email FROM organizations o
      LEFT JOIN business_settings s ON s.organization_id=o.id WHERE o.id=$1`,[org])).rows[0];
  });
  route('PATCH',/^\/business\/settings$/,({tx,actor,b})=>one(tx,`INSERT INTO business_settings(organization_id,contact_email) VALUES($1,$2)
    ON CONFLICT(organization_id) DO UPDATE SET contact_email=excluded.contact_email RETURNING *`,[business(actor),contacts(b.contact_email)]));
  route('GET',/^\/admin\/business-directory$/,async({tx,actor})=>{
    admin(actor);
    return {organizations:(await tx.query('SELECT * FROM organizations ORDER BY name')).rows,
      brands:(await tx.query('SELECT * FROM brands ORDER BY organization_id,id')).rows,
      venues:(await tx.query('SELECT * FROM venues ORDER BY organization_id,id')).rows};
  });
  route('POST',/^\/admin\/business-venues\/([^/]+)\/verification$/,({tx,actor,m,b})=>verifyVenue(tx,actor,m[1],b));
  route('GET',/^\/admin\/service-products$/,({tx,actor})=>{admin(actor);return products(tx,true);});
  route('PATCH',/^\/admin\/service-products\/([^/]+)$/,({tx,actor,m,b})=>updateProduct(tx,actor,m[1],b));
  route('GET',/^\/admin\/service-products\/([^/]+)\/versions$/,async({tx,actor,m})=>{
    admin(actor);
    return (await tx.query('SELECT * FROM service_product_versions WHERE product_id=$1 ORDER BY version DESC',[m[1]])).rows;
  });
  route('GET',/^\/admin\/business-inquiries$/,({tx,actor})=>{admin(actor);return listInquiries(tx,actor);});
  route('POST',/^\/admin\/business-inquiries\/([^/]+)\/reply$/,({tx,actor,m,b})=>reply(tx,actor,m[1],b));
}
