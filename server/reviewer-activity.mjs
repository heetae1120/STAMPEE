import {sumBySource} from './analytics/stamps.mjs';

import {access,open} from './compliance/common.mjs';
import {disclosure} from './compliance/campaigns.mjs';
import { reviewer } from './campaigns.mjs';
import { activity } from './queries.mjs';
import { refreshGrowth, reviewerStats } from './reviewer-growth.mjs';
import { ownApplication, ownProfile, reviewOverdue } from './reviewer-profile.mjs';
import { date, https, integer, list, requireThat, text, uuid } from './validation.mjs';
import { audit, one } from './records.mjs';

export async function reviewerDashboard(tx,actor,now){
  reviewer(actor);
  const data=await activity(tx,actor,now,{classifyStamps:true});
  const stats=await reviewerStats(tx,actor.id);
  const notificationsEnabled=tx.member?.notifications??true;
  return {...data,stampTotals:sumBySource(data.ledger),notificationsEnabled,profile:await ownProfile(tx,actor),stats,growth:await refreshGrowth(tx,actor.id,stats)};
}
export async function applicationDetail(tx,actor,id,now){
  const a=await ownApplication(tx,actor,uuid(id));
  const {rows}=await tx.query(`SELECT c.title,c.stamps,c.details->>'brand' AS brand,c.announce_at,c.recruit_end,o.scheduled_at,o.preferred_at,
    o.schedule_request,o.tracking,o.shipping,o.shipped_at,o.received_at,
    r.id AS review_id,s.content,d.reason AS review_reason,rd.content AS draft
    FROM campaigns c LEFT JOIN operations o ON o.application_id=$2 LEFT JOIN reviews r ON r.application_id=$2
    LEFT JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
    LEFT JOIN review_decisions d ON d.review_id=r.id AND d.revision=r.revision
    LEFT JOIN reviewer_review_drafts rd ON rd.application_id=$2 WHERE c.id=$1`,[a.campaign_id,a.id]);
  const {shipping,...details}=rows[0];
  let own=a.status==='selected'&&a.kind==='delivery'?shipping:null;
  if(tx.vault&&own){
    await access(tx,actor.id,a.id,'shipping.self');
    own=open(tx,'shipping:'+a.id,own.encrypted);
  }
  return {...a,...details,review_overdue:reviewOverdue(a,now),shipping:own,...(tx.vault?await disclosure(tx,{id:a.campaign_id}):{})};
}
export async function saveDraft(tx,actor,id,b,now){
  const row=await ownApplication(tx,actor,uuid(id),true);
  requireThat(row.status==='selected'&&row.experience_state==='completed'&&['experiencing','reviewing'].includes(row.campaign_state)
    &&(!row.review_status||row.review_status==='changes'),'지금은 리뷰 초안을 저장할 수 없어요.');
  requireThat(!reviewOverdue(row,now),'리뷰 마감이 지나 초안을 변경할 수 없어요.');
  const content={url:https(b.url,'url',true),additional:list(b.additional,'additional',https,10),message:text(b.message,'message',1500,false),
    missions:list(b.missions,'missions',(v,k)=>integer(v,k,0,row.details.mission.length-1)),experienced:b.experienced===true,disclosed:b.disclosed===true};
  return one(tx,`INSERT INTO reviewer_review_drafts(application_id,content) VALUES($1,$2)
    ON CONFLICT(application_id) DO UPDATE SET content=excluded.content,saved_at=now() RETURNING saved_at`,[id,content]);
}
export async function suggestVisit(tx,actor,id,b){
  const row=await ownApplication(tx,actor,uuid(id),true);
  requireThat(row.kind==='visit'&&row.status==='selected'&&row.campaign_state==='experiencing'
    &&['pending','scheduled'].includes(row.experience_state),'이 체험의 방문 희망 일정을 제출할 수 없어요.');
  const value=date(b.preferredAt,'preferredAt');
  requireThat(Date.parse(value)>=Date.parse(row.experience_start)&&Date.parse(value)<=Date.parse(row.experience_end),'체험 기간에 속하는 날짜를 선택해 주세요.',422,'VALIDATION');
  const reason=text(b.reason,'reason',500);
  await tx.query('UPDATE operations SET preferred_at=$2,schedule_request=$3,updated_at=now() WHERE application_id=$1',[id,value,reason]);
  await audit(tx,actor.id,row.campaign_id,'experience.schedule_request',id,'방문 희망 일정 제출',{preferredAt:value});
  return {scheduled:false,preferredAt:value};
}
export async function calendar(tx,actor){
  reviewer(actor);
  const rows=(await tx.query(`SELECT a.id,a.status,c.id AS campaign_id,c.title,c.kind,c.state,c.recruit_end,c.announce_at,
    c.review_due,c.details->'delivery'->>'expectedAt' AS delivery_at,o.scheduled_at,o.preferred_at,o.shipped_at,o.received_at,r.status AS review_status,
    (SELECT max(created_at) FROM audit_events WHERE campaign_id=c.id AND action='campaign.state' AND changes->>'to'='completed') AS closed
    FROM applications a JOIN campaigns c ON c.id=a.campaign_id LEFT JOIN operations o ON o.application_id=a.id
    LEFT JOIN reviews r ON r.application_id=a.id WHERE a.reviewer_id=$1 AND a.status<>'cancelled' AND c.state<>'cancelled'`,[actor.id])).rows;
  const events=rows.flatMap(a=>[
    ['recruit','모집 마감',a.recruit_end],['announce','선정 발표',a.announce_at],['visit','확정 방문',a.scheduled_at],
    ['visit_request','희망 방문',a.preferred_at],['delivery','배송 예정',a.status==='selected'?a.delivery_at:null],
    ['shipped','상품 발송',a.shipped_at],['received','상품 수령',a.received_at],[a.review_status==='changes'?'revision':'review',a.review_status==='changes'?'리뷰 보완 마감':'리뷰 마감',a.status==='selected'?a.review_due:null],
    ['completed','캠페인 종료',a.closed],
  ].filter(([, ,at])=>at).map(([type,name,at])=>({id:a.id+'-'+type,type,name,at,title:a.title,application_id:a.id})));
  const rescheduled=(await tx.query(`SELECT e.id,a.id AS application_id,c.title,e.created_at AS at FROM audit_events e
    JOIN applications a ON a.id::text=e.target JOIN campaigns c ON c.id=a.campaign_id
    WHERE a.reviewer_id=$1 AND e.action='experience.state' AND e.changes->>'from'='scheduled' AND e.changes->>'to'='scheduled'`,[actor.id])).rows;
  for(const event of rescheduled)events.push({...event,type:'visit_change',name:'방문 일정 변경'});
  const simultaneous=new Map();
  for(const event of events.filter(e=>e.type==='visit')){
    const key=Date.parse(event.at);
    simultaneous.set(key,(simultaneous.get(key)??0)+1);
  }
  return events.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).map(event=>({...event,conflict:event.type==='visit'&&(simultaneous.get(Date.parse(event.at))??0)>1}));
}
