import {registerCreatorRoutes} from './creator-membership.mjs';
import {groupKinds} from '../app/data/notification-groups.ts';
import {audit} from './records.mjs';

import { refreshStates, reviewer } from './campaigns.mjs';
import { ownProfile, saveProfile } from './reviewer-profile.mjs';
import { applicationDetail, calendar, reviewerDashboard, saveDraft, suggestVisit } from './reviewer-activity.mjs';
import { bookmarkReminders, bookmarks, recommendations, setBookmark } from './reviewer-discovery.mjs';
import { announceReviewers, createCase, directory, listCases, policy, replyCase, updateException, updatePolicy, updateRestriction } from './reviewer-admin.mjs';
import { reminders } from './workflow.mjs';
import { list, choice, requireThat, uuid } from './validation.mjs';

// Match inbox display groups independently of optional delivery preferences.
// Essential notices (e.g. review_due) belong on the activity tab.
function inboxScope(account,group,campaign){
  const values=[account],where=['n.account_id=$1'];
  if(campaign!=null){
    values.push(uuid(campaign,'campaign').toLowerCase());
    where.push(`n.subject=$${values.length}`);
  }
  if(group==='unread')where.push('n.read_at IS NULL');
  else if(group!=null&&group!=='all'){
    choice(group,'group',Object.keys(groupKinds));
    const activity=group==='activity';
    values.push(activity?Object.entries(groupKinds).filter(([k])=>k!=='activity').flatMap(([,v])=>v):groupKinds[group]);
    where.push(`n.kind ${activity?'<> ALL':'= ANY'}($${values.length}::text[])`);
  }
  return {where:where.join(' AND '),values};
}

async function runForReviewer(tx,actor,now){
  await reminders(tx,actor,now);
  await bookmarkReminders(tx,actor,now);
}
export function runReviewerReminders(db,now=new Date().toISOString()){
  return db.transaction(async tx=>{
    await refreshStates(tx,now);
    const accounts=(await tx.query('SELECT reviewer_id FROM campaign_bookmarks UNION SELECT reviewer_id FROM applications')).rows;
    for(const row of accounts)await runForReviewer(tx,{id:row.reviewer_id,role:'reviewer'},now);
  });
}

export function registerReviewerRoutes(route){
  registerCreatorRoutes(route);
  const profile=({tx,actor,b,query,req})=>{
    // A member's profile can only be addressed by the signed-in session.
    if(tx.member){
      const targets=['id','account_id','accountId','memberId','userId','user_id','reviewer_id','role'];
      requireThat(!targets.some(k=>query.has(k)||Object.hasOwn(b,k)),
        '본인 프로필만 조회하고 수정할 수 있어요.',403,'PROFILE_SCOPE');
    }
    return req.method==='GET'?ownProfile(tx,actor):saveProfile(tx,actor,b);
  };
  route('GET',/^\/reviewer\/profile$/,profile);
  route('PATCH',/^\/reviewer\/profile$/,profile);
  route('GET',/^\/reviewer\/dashboard$/,({tx,actor,now})=>reviewerDashboard(tx,actor,now));
  route('GET',/^\/reviewer\/calendar$/,({tx,actor})=>calendar(tx,actor));
  route('GET',/^\/reviewer\/recommendations$/,({tx,actor,query,now})=>recommendations(tx,actor,query,now));
  route('GET',/^\/reviewer\/bookmarks$/,({tx,actor,query})=>bookmarks(tx,actor,query));
  route('POST',/^\/reviewer\/bookmarks\/([^/]+)$/,({tx,actor,m,b,now})=>setBookmark(tx,actor,m[1],b,now));
  route('GET',/^\/reviewer\/applications\/([^/]+)$/,({tx,actor,m,now})=>applicationDetail(tx,actor,m[1],now));
  route('PATCH',/^\/reviewer\/applications\/([^/]+)\/draft$/,({tx,actor,m,b,now})=>saveDraft(tx,actor,m[1],b,now));
  route('POST',/^\/reviewer\/applications\/([^/]+)\/visit$/,({tx,actor,m,b})=>suggestVisit(tx,actor,m[1],b));
  route('GET',/^\/reviewer\/inbox$/,async({tx,actor,now,query})=>{
    reviewer(actor);
    const {where,values}=inboxScope(actor.id,query.get('group'),query.get('campaign'));
    const paged=query.get('paged')==='1';
    const after=query.has('after')?uuid(query.get('after'),'after'):null;
    await runForReviewer(tx,actor,now);
    values.push(after);
    const rows=(await tx.query(`SELECT n.*,a.id AS application_id FROM notifications n LEFT JOIN applications a
      ON a.reviewer_id=n.account_id AND a.campaign_id::text=n.subject WHERE ${where}
      AND ($${values.length}::uuid IS NULL OR (n.created_at,n.id)<(SELECT created_at,id FROM notifications
        WHERE id=$${values.length} AND account_id=$1))
      ORDER BY n.created_at DESC,n.id DESC LIMIT 101`,values)).rows;
    const next=rows.length>100?rows[99].id:null;
    return paged?{rows:rows.slice(0,100),next}:rows.slice(0,100);
  });
  route('POST',/^\/reviewer\/inbox\/read-all$/,async({tx,actor,b})=>{
    reviewer(actor);
    const {where,values}=inboxScope(actor.id,b.group,b.campaign);
    await tx.query(`UPDATE notifications n SET read_at=now() WHERE ${where} AND n.read_at IS NULL`,values);
    return {read:true};
  });
  route('PATCH',/^\/reviewer\/inbox\/preferences$/,async({tx,actor,b})=>{
    reviewer(actor);
    const muted=list(b.muted,'muted',(value,key)=>choice(value,key,Object.keys(groupKinds)),4);
    await tx.query(`INSERT INTO reviewer_profiles(account_id,muted_groups) VALUES($1,$2)
      ON CONFLICT(account_id) DO UPDATE SET muted_groups=excluded.muted_groups`,[actor.id,muted]);
    if(tx.native&&muted.length)await tx.query(`UPDATE transaction_mail t SET retry_blocked=true,
      state=CASE WHEN t.state='queued' THEN 'cancelled' ELSE t.state END,
      changed_at=CASE WHEN t.state='queued' THEN now() ELSE t.changed_at END
      FROM notifications n WHERE n.id=t.notification_id AND n.account_id=$1
      AND n.kind=ANY($2::text[]) AND t.state IN ('queued','sending')`,[actor.id,muted.flatMap(k=>groupKinds[k])]);
    await audit(tx,actor.id,null,'reviewer.notifications',actor.id,'알림 수신 설정',{muted});
    return {muted};
  });
  route('GET',/^\/reviewer\/support$/,({tx,actor})=>{reviewer(actor);return listCases(tx,actor);});
  route('POST',/^\/reviewer\/support$/,({tx,actor,b})=>createCase(tx,actor,b));
  route('POST',/^\/reviewer\/support\/([^/]+)\/reply$/,({tx,actor,m,b})=>{reviewer(actor);return replyCase(tx,actor,m[1],b);});
  route('POST',/^\/admin\/reviewer-announcements$/,({tx,actor,b})=>announceReviewers(tx,actor,b));
  route('GET',/^\/admin\/reviewer-directory$/,({tx,actor})=>directory(tx,actor));
  route('GET',/^\/admin\/reviewer-policy$/,({tx,actor})=>policy(tx,actor));
  route('PATCH',/^\/admin\/reviewer-policy\/(recommendation|levels|achievements)\/([a-z0-9-]+)$/,({tx,actor,m,b})=>updatePolicy(tx,actor,m[1],m[2],b));
  route('PATCH',/^\/admin\/reviewers\/([a-z0-9-]+)\/restriction$/,({tx,actor,m,b})=>updateRestriction(tx,actor,m[1],b));
  route('PATCH',/^\/admin\/reviewer-applications\/([^/]+)\/exception$/,({tx,actor,m,b})=>updateException(tx,actor,m[1],b));
  route('GET',/^\/admin\/reviewer-support$/,({tx,actor})=>listCases(tx,actor));
  route('POST',/^\/admin\/reviewer-support\/([^/]+)\/reply$/,({tx,actor,m,b})=>replyCase(tx,actor,m[1],b));
}
