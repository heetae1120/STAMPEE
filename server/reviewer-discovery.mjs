
import { getCampaign, reviewer } from './campaigns.mjs';
import { one, notify } from './records.mjs';
import { ownProfile } from './reviewer-profile.mjs';
import { publicCampaigns } from './campaigns.mjs';
import { requireThat, yes } from './validation.mjs';

const savedSelect=`SELECT c.id,c.title,c.kind,c.category,c.state,c.recruit_end,c.recruit_start,c.details->>'region' AS region,
  c.details->>'benefit' AS benefit,c.stamps,c.published_at,b.saved_at
  FROM campaign_bookmarks b JOIN campaigns c ON c.id=b.campaign_id WHERE b.reviewer_id=$1`;
export async function bookmarks(tx,actor,query){
  reviewer(actor);
  const rows=(await tx.query(savedSelect+' ORDER BY c.recruit_end,c.id',[actor.id])).rows;
  return rows.filter(c=>['state','category'].every(key=>!query.get(key)||c[key]===query.get(key)));
}
import {conversion} from './measurement.mjs';
export async function setBookmark(tx,actor,id,b,now){
  reviewer(actor);
  const active=yes(b.saved,'saved'), campaign=await getCampaign(tx,id);
  if(active){
    requireThat(campaign.published_at,'공개된 체험단만 찜할 수 있어요.',404,'NOT_FOUND');
    await tx.query('INSERT INTO campaign_bookmarks(reviewer_id,campaign_id,saved_at) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[actor.id,id,now]);
    await conversion(tx,actor.id,'add_to_favorites',{campaign:id,key:id});
  }else await tx.query('DELETE FROM campaign_bookmarks WHERE reviewer_id=$1 AND campaign_id=$2',[actor.id,id]);
  return {saved:active};
}
export async function bookmarkReminders(tx,actor,now){
  reviewer(actor);
  const limit=Date.parse(now)+48*3600000;
  const rows=(await tx.query(savedSelect+" AND c.state='open'",[actor.id])).rows;
  for(const row of rows){
    if(Date.parse(row.saved_at)<=Date.parse(row.recruit_start)&&Date.parse(row.recruit_start)<=Date.parse(now))
      await notify(tx,actor.id,'bookmark_open',row.id,row.title+' 모집이 시작됐어요.','bookmark:open:'+actor.id+':'+row.id);
    if(Date.parse(row.recruit_end)<=limit)
      await notify(tx,actor.id,'bookmark_due',row.id,row.title+' 모집 마감이 가까워요.','bookmark:due:'+actor.id+':'+row.id);
  }
}
export async function recommendations(tx,actor,query,now){
  reviewer(actor);
  const prefs=await ownProfile(tx,actor);
  if(prefs.restricted)return {rows:[],restricted:true,needsInterests:false};
  const filter=new URLSearchParams(query);
  filter.set('state','open');
  const data=await publicCampaigns(tx,filter,now);
  const {weights}=await one(tx,'SELECT weights FROM reviewer_policy WHERE id=true');
  const applications=(await tx.query(`SELECT a.campaign_id,c.category,r.status AS review_status FROM applications a JOIN campaigns c ON c.id=a.campaign_id
    LEFT JOIN reviews r ON r.application_id=a.id WHERE a.reviewer_id=$1`,[actor.id])).rows;
  const saved=await bookmarks(tx,actor,new URLSearchParams());
  const applied=new Set(applications.map(a=>a.campaign_id));
  const history=new Set(applications.filter(a=>a.review_status==='approved').map(a=>a.category));
  const interests=new Set(saved.map(c=>c.category));
  const registered=[...new Set([...prefs.channels,...prefs.links.map(link=>link.type)])];
  const rows=data.filter(c=>!applied.has(c.id)).map(c=>{
    let score=0;
    const reasons=[];
    const match=(condition,key,reason)=>{if(condition&&weights[key]>0){score+=weights[key];reasons.push(reason);}};
    match(prefs.categories.includes(c.category),'category','관심 카테고리');
    match(prefs.region&&c.details.region&&c.details.region.startsWith(prefs.region),'region','내 활동 지역');
    match(prefs.kinds.includes(c.kind),'kind','선호하는 체험 방식');
    if(c.details.premierChannel){
      match(registered.includes(c.details.premierChannel),'channel','선호 콘텐츠 채널');
    }else{
      match(prefs.links.some(link=>c.channels.includes(link.type)),'channel','등록한 채널로 참여 가능');
      match(!prefs.links.some(link=>c.channels.includes(link.type))&&registered.some(ch=>c.channels.includes(ch)),'channel','선호 콘텐츠 채널');
    }
    match(history.has(c.category),'history','완료했던 체험과 같은 카테고리');
    match(interests.has(c.category),'similar','찜한 체험과 비슷한 카테고리');
    match(c.distanceKm!=null&&c.distanceKm<=5,'distance','제공한 위치에서 5km 이내');
    match(Date.parse(c.recruit_end)-Date.parse(now)<=48*3600000,'deadline','48시간 이내 모집 마감');
    const eligibility=c.details.premierChannel?
      ({blog:'네이버 블로그',instagram:'인스타그램',youtube:'유튜브'}[c.details.premierChannel]+' 프리미어 전용'):
      c.details.eligibility.length?'공고의 신청 자격을 직접 확인해 주세요.':null;
    if(eligibility)score-=2;
    return {...c,score,reasons:reasons.length?reasons:['현재 모집 중'],eligibility};
  }).sort((a,b)=>b.score-a.score||Date.parse(a.recruit_end)-Date.parse(b.recruit_end)||a.id.localeCompare(b.id));
  return {rows:rows.slice(0,24),needsInterests:!prefs.categories.length&&!prefs.region&&!registered.length&&saved.length===0&&history.size===0};
}
