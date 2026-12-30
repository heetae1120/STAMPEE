
import {access} from './compliance/common.mjs';
import { admin, getCampaign, manageable, writeCampaign, moveCampaign } from './campaigns.mjs';
import { business, orgRecord } from './business-org.mjs';
import { one, audit } from './records.mjs';
import { manageDetail, report } from './queries.mjs';
import { requireThat, text, uuid, list, yes, dates, date } from './validation.mjs';

export async function campaignList(tx,actor,query,now) {
  const org=business(actor);
  const rows=(await tx.query(`SELECT c.*,count(a.id) FILTER(WHERE a.status<>'cancelled')::int AS applicants,
    count(*) FILTER(WHERE a.status='selected')::int AS selected,
    count(*) FILTER(WHERE a.status='applied' AND bc.submitted_at IS NULL)::int AS unreviewed,
    count(*) FILTER(WHERE a.status='selected' AND c.kind='visit' AND o.state='pending')::int AS visits,
    count(*) FILTER(WHERE a.status='selected' AND c.kind='delivery' AND o.state IN ('pending','preparing','shipped'))::int AS deliveries,
    count(*) FILTER(WHERE o.state='completed')::int AS experienced,count(r.id)::int AS submitted,
    count(*) FILTER(WHERE r.status='submitted')::int AS pending_reviews,
    count(*) FILTER(WHERE r.status='approved')::int AS approved
    FROM campaigns c LEFT JOIN applications a ON a.campaign_id=c.id
    LEFT JOIN operations o ON o.application_id=a.id LEFT JOIN reviews r ON r.application_id=a.id
    LEFT JOIN business_candidates bc ON bc.application_id=a.id
    WHERE c.organization_id=$1 GROUP BY c.id ORDER BY c.created_at DESC,c.id`,[org])).rows;
  const search=query.get('q')?.trim().toLowerCase();
  const filtered=rows.filter(c=>['state','brand_id','venue_id'].every(key=>!query.get(key)||query.get(key)===c[key])
    && (!search||c.title.toLowerCase().includes(search)));
  const campaignIds=filtered.map(c=>c.id);
  const recent=await tx.query(`SELECT a.id,a.action,a.created_at,a.campaign_id,c.title FROM audit_events a
    JOIN campaigns c ON c.id=a.campaign_id WHERE c.organization_id=$1 AND a.campaign_id=ANY($2::uuid[])
    ORDER BY a.created_at DESC,a.id LIMIT 8`,[org,campaignIds]);
  const content=await tx.query(`SELECT c.title,c.id,a.channel,s.content->>'url' AS url FROM campaigns c JOIN applications a ON a.campaign_id=c.id
    JOIN reviews r ON r.application_id=a.id AND r.status='approved'
    JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
    WHERE c.organization_id=$1 AND c.id=ANY($2::uuid[]) ORDER BY s.submitted_at DESC LIMIT 5`,[org,campaignIds]);
  if(tx.vault&&actor.verification!=='verified')return {campaigns:filtered.filter(c=>['draft','changes'].includes(c.state)),recent:[],content:[],now};
  return {campaigns:filtered,recent:recent.rows,content:content.rows,now};
}
export async function saveBusinessCampaign(tx,actor,b,id) {
  const org=business(actor);
  const old=id?await getCampaign(tx,id,true):null;
  if(old)manageable(actor,old);
  const brand=await orgRecord(tx,'brands',org,b.brand_id);
  const venue=b.kind==='visit'?await orgRecord(tx,'venues',org,b.venue_id):null;
  if(venue)requireThat(venue.brand_id===brand.id,'브랜드에 등록된 매장을 선택해 주세요.',422,'VALIDATION');
  const row=await writeCampaign(tx,actor,{...b,brand:brand.profile.name,venue:venue?.profile.name,region:venue?.profile.region??b.region,
    visit:venue?{...b.visit,address:venue.profile.address,latitude:venue.profile.latitude,longitude:venue.profile.longitude,
      naverUrl:venue.profile.naverUrl,hours:b.visit?.hours||venue.profile.hours}:undefined},id,
    {brandId:brand.id,venueId:venue?.id??null});
  return row;
}
export async function submitForReview(tx,actor,id,b,now) {
  business(actor);
  const row=await getCampaign(tx,id,true);
  manageable(actor,row);
  requireThat(row.brand_id&& (row.kind!=='visit'||row.venue_id),'등록된 브랜드와 매장을 연결해 주세요.');
  return moveCampaign(tx,actor,id,{...b,state:'pending'},now);
}
export async function cloneCampaign(tx,actor,id,b,now) {
  business(actor);
  const row=await getCampaign(tx,id);
  manageable(actor,row);
  const start=date(b.recruit_start,'recruit_start');
  requireThat(Date.parse(start)>=Date.parse(now),'새로운 모집 시작일을 선택해 주세요.',422,'VALIDATION');
  const shift=Date.parse(start)-Date.parse(row.recruit_start);
  const schedule=Object.fromEntries(dates.map(key=>[key,new Date(Date.parse(row[key])+shift).toISOString()]));
  const details={...row.details};
  if(details.delivery)details.delivery={...details.delivery,expectedAt:new Date(Date.parse(details.delivery.expectedAt)+shift).toISOString()};
  const data={...row,...details,...schedule,title:text(b.title,'title',120),quota:b.quota??row.quota,channels:b.channels??row.channels};
  const saved=await (row.brand_id?saveBusinessCampaign(tx,actor,data):writeCampaign(tx,actor,data));
  await audit(tx,actor.id,saved.id,'campaign.clone',row.id,'캠페인 복제·재진행',{from:row.id,quota:data.quota,recruit_start:start});
  return saved;
}
export async function campaignDetail(tx,actor,id,query) {
  if(actor.role!=='admin')business(actor);
  if(tx.vault&&actor.role==='business'&&actor.verification!=='verified'){
    const c=await getCampaign(tx,id);
    manageable(actor,c);
    requireThat(['draft','changes'].includes(c.state),'인증 후 운영 내역을 확인할 수 있어요.',403,'VERIFICATION_PENDING');
  }
  const detail=await manageDetail(tx,actor,id,query);
  const flags=(await tx.query(`SELECT bc.* FROM business_candidates bc JOIN applications a ON a.id=bc.application_id
    WHERE a.campaign_id=$1`,[id])).rows;
  const byId=new Map(flags.map(item=>[item.application_id,item]));
  const channel=query.get('channel'), history=query.get('history'), review=query.get('review');
  return {...detail,applicants:detail.applicants.filter(a=>
    (!channel||a.channel===channel)&&(!history || (history==='experienced')===(a.completed>0))&&(!review||a.review_status===review))
    .map(a=>({...a,candidate:byId.get(a.id)??null}))};
}
export async function bookmark(tx,actor,id,b) {
  const org=business(actor);
  const {status}=await one(tx,`SELECT a.status FROM applications a JOIN campaigns c ON c.id=a.campaign_id
    WHERE a.id=$1 AND c.organization_id=$2 FOR UPDATE OF a`,[uuid(id),org]);
  const bookmarked=yes(b.bookmarked,'bookmarked');
  requireThat(!bookmarked||status!=='cancelled','취소된 신청은 관심 목록에 추가할 수 없어요.');
  return one(tx,`INSERT INTO business_candidates(application_id,bookmarked) VALUES($1,$2)
    ON CONFLICT(application_id) DO UPDATE SET bookmarked=excluded.bookmarked RETURNING *`,[id,bookmarked]);
}
export async function candidates(tx,actor,id,b) {
  business(actor);
  const row=await getCampaign(tx,id,true);
  manageable(actor,row);
  requireThat(row.state==='selecting','선정 기간에 후보를 제출할 수 있어요.');
  const ids=list(b.ids,'ids',uuid,100);
  requireThat(ids.length,'신청자를 선택해 주세요.',422,'VALIDATION');
  const matches=await tx.query("SELECT id FROM applications WHERE campaign_id=$1 AND status IN ('applied','reserve') AND id=ANY($2::uuid[]) FOR UPDATE",[id,ids]);
  requireThat(matches.rows.length===ids.length,'선정 가능한 신청자를 찾을 수 없어요.',404,'NOT_FOUND');
  const changed=await tx.query(`INSERT INTO business_candidates(application_id,submitted_at,submitted_by)
    SELECT id,now(),$2 FROM unnest($1::uuid[]) AS ids(id)
    ON CONFLICT(application_id) DO UPDATE SET submitted_at=excluded.submitted_at,submitted_by=excluded.submitted_by
    WHERE business_candidates.submitted_at IS NULL RETURNING application_id`,[ids,actor.id]);
  if(changed.rows.length)await audit(tx,actor.id,id,'application.candidates',id,'선정 후보 제출',{ids:changed.rows.map(a=>a.application_id)});
  return {count:changed.rows.length};
}
const csvRow=(values)=>values.map(value=>'"'+String(value??'').replace(/^[\s\uFEFF]*[=+\-@\u0009\u000D\u000A]/u,match=>"'"+match).replaceAll('"','""')+'"').join(',');
export async function contentCsv(tx,actor,id,query) {
  const {campaign,applicants}=await campaignDetail(tx,actor,id,query);
  if(tx.vault)await access(tx,actor.id,id,'content.export');
  const rows=applicants.filter(a=>a.content&&a.status==='selected').flatMap(a=>[a.content.url,...a.content.additional].map(url=>
    [campaign.title,tx.vault?'':a.nickname,a.channel,a.review_status,a.submitted_at,a.content.missions.length,campaign.details.mission.length,url]));
  const header=['캠페인','리뷰어','채널','검수 상태','제출일','수행 미션','필수 미션','콘텐츠 URL'];
  return {filename:'stampee-content-'+id+'.csv',csv:'\uFEFF'+[header,...rows].map(csvRow).join('\r\n')};
}
export async function businessReport(tx,actor,id,format) {
  if(actor.role!=='admin')business(actor);
  const summary=await report(tx,actor,id);
  const campaign=await getCampaign(tx,id);
  const metrics=await one(tx,`SELECT avg(
    jsonb_array_length(s.content->'missions')::float / NULLIF(jsonb_array_length(c.details->'mission'),0)
    ) AS "missionRate" FROM reviews r JOIN applications a ON a.id=r.application_id
    JOIN campaigns c ON c.id=a.campaign_id JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
    WHERE c.id=$1 AND r.status='approved'`,[id]);
  const competition=summary.quota?(summary.total-summary.cancelled)/summary.quota:null;
  const result={...summary,...metrics,competition,campaign};
  if(format!=='csv')return result;
  const header=['캠페인','브랜드','매장','상태','계획 시작','계획 종료','실제 공개','실제 완료','정원','신청','선정','체험','제출','승인','미션 이행률','채널','콘텐츠 URL'];
  const base=[summary.title,campaign.details.brand,campaign.details.venue,summary.state,summary.period.start,summary.period.end,
    summary.publishedAt,summary.completedAt,summary.quota,summary.total,summary.selected,summary.experienced,summary.submitted,summary.approved,metrics.missionRate];
  const rows=summary.content.length?summary.content.map(({channel,url})=>[...base,channel,url]):[[...base,'','']];
  return {filename:'stampee-'+id+'.csv',csv:'\uFEFF'+[header,...rows].map(csvRow).join('\r\n')};
}
