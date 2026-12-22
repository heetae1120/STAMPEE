import {brandProfile} from './profile.mjs';
import {randomUUID} from 'node:crypto';
import {audit} from '../records.mjs';
import {saveProfile,defaultProfile} from '../reviewer-profile.mjs';
import {choice,text,requireThat,yes} from '../validation.mjs';
import {signupPolicies} from '../compliance/policies.mjs';
import {consent,forbidden,oneRow,random} from './security.mjs';

export function address(input){
  const email=text(input,'email',254).toLowerCase();
  requireThat(/^[a-z0-9_+-][a-z0-9_+.-]{0,63}(?<!\.)@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email)&&!email.includes('..'),'이메일 주소를 확인해 주세요.',422,'EMAIL');
  return email;
}
export function password(b){
  const p=b.password;
  requireThat(typeof p==='string'&&[...p].length>=12&&Buffer.byteLength(p)<=72&&p===b.confirm,
    '비밀번호는 12자 이상, UTF-8 72바이트 이내로 두 번 동일하게 입력해 주세요.',422,'PASSWORD');
  return p;
}
export const findMember=(tx,email)=>oneRow(tx,`SELECT m.*,a.nickname,a.auth_subject FROM members m
  JOIN accounts a ON a.id=m.account_id WHERE m.email=$1 FOR UPDATE OF m`,[email]);

export function links(sec,provider){
  async function issue(tx,template,to,accountId=null,extra={}){
    // Repeated clicks on the same live request must not cancel the first mail.
    // An expired link can always be replaced, subject to the request limits.
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['mail:'+template+':'+to]);
    if(await oneRow(tx,`SELECT 1 FROM auth_links WHERE purpose=$1 AND recipient=$2
        AND account_id IS NOT DISTINCT FROM $3 AND issued_at>now()-interval '1 minute' AND expires_at>now()`,
        [template,to,accountId]))return {ok:true};
    const token=random();
    if(template!=='admin')await tx.query("DELETE FROM auth_links WHERE purpose=$1 AND ((recipient=$2 AND account_id IS NOT DISTINCT FROM $3) OR (account_id=$3 AND $1<>'team'))",[template,to,accountId]);
    const life=template==='team'||template==='admin'?1440:template==='reset'?15:30;
    await tx.query(`INSERT INTO auth_links(digest,purpose,recipient,account_id,extra,expires_at) VALUES($1,$2,$3,$4,$5,now()+$6*interval '1 minute')`,
      [sec.digest(token),template,to,accountId,extra,life]);
    const mail={template,to,accountId,link:sec.origin+'/confirm#'+template+'='+token};
    await provider.queue(tx,mail);
    return {mail};
  }
  async function use(tx,token,purpose){
    const link=await oneRow(tx,`DELETE FROM auth_links WHERE digest=$1 AND purpose=$2 AND expires_at>now() RETURNING *`,
      [sec.digest(text(token,'token',64)),purpose]);
    requireThat(link,'링크가 만료되었거나 유효하지 않아요.',400,'LINK');
    return link;
  }
  return {issue,use};
}

export async function register(tx,b,identity,provider,admin){
  const role=admin?'admin':choice(b.role,'role',['reviewer','business']);
  const accepted=admin?null:await signupPolicies(tx);
  if(!admin)requireThat(b.service===true&&b.privacy===true&&b.version===accepted.version,'필수 약관을 확인해 주세요.',422,'CONSENT');
  // Only a server-validated, one-use OAuth ticket can select this branch.
  if(identity?.socialOnly===true){
    forbidden(!admin&&!b.email&&!b.password&&!b.confirm);
    const id=randomUUID();
    await tx.query("INSERT INTO accounts(id,nickname) VALUES($1,'새 회원')",[id]);
    await tx.query('INSERT INTO account_roles VALUES($1,$2)',[id,role]);
    const {rows:[member]}=await tx.query(`INSERT INTO members(account_id,role,status,social_verified_at,signup_channel)
      VALUES($1,$2,'ACTIVE',now(),$3) RETURNING *`,[id,role,identity.subject.startsWith('trial:')?'owner_trial':identity.provider]);
    await identity.bind(tx,id);
    for(const doc of accepted.docs)await consent(tx,id,doc.policy,b[doc.policy]===true,doc);
    if(role==='reviewer')await tx.query('INSERT INTO stamp_wallets VALUES($1)',[id]);
    await audit(tx,id,null,'social.signup',identity.provider,'소셜 계정 가입');
    return {id,member};
  }
  const email=admin?.recipient??address(b.email);
  password(b);
  const id=randomUUID();
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',[email]);
  const existing=await findMember(tx,email);
  requireThat(!existing,'가입할 수 없는 주소예요. 로그인 또는 비밀번호 찾기를 이용해 주세요.',409,'DUPLICATE');
  const nickname=admin?text(b.nickname,'nickname',40):'새 회원';
  tx.beforeCreate?.();
  const subject=await provider.create(email,b.password,!!admin,tx.intent);
  await tx.query('INSERT INTO accounts(id,nickname,auth_subject) VALUES($1,$2,$3)',[id,nickname,subject]);
  await tx.query('INSERT INTO account_roles VALUES($1,$2)',[id,role]);
  await tx.query('INSERT INTO members(account_id,role,email) VALUES($1,$2,$3)',[id,role,email]);
  if(admin){
    await tx.query("UPDATE members SET status='ACTIVE',verified_at=now(),onboarded_at=now() WHERE account_id=$1",[id]);
    await tx.query('INSERT INTO admin_role_assignments(account_id,role_id,granted_by) VALUES($1,$2,$3)',[id,admin.extra.role,admin.account_id]);
    await audit(tx,admin.account_id,null,'admin.activate',id,'초대 수락',{role:admin.extra.role});
  }else{
    for(const doc of accepted.docs)await consent(tx,id,doc.policy,b[doc.policy]===true,doc);
    if(role==='reviewer')await tx.query('INSERT INTO stamp_wallets VALUES($1)',[id]);
    if(identity)await identity.bind(tx,id);
  }
  return {id,email};
}

export async function onboard(tx,s,b,link){
  const id=s.account_id;
  const nickname=text(b.nickname,'nickname',40);
  if(s.role==='reviewer'){
    forbidden(!s.onboarded_at&&!link);
    const links=[['blog','네이버 블로그',b.url],['instagram','인스타그램',b.instagram],['youtube','유튜브',b.youtube]]
      .filter(([, ,url])=>url).map(([type,name,url])=>({type,name,url}));
    await saveProfile(tx,{id,role:s.role},{...defaultProfile,nickname,region:b.region,categories:b.categories??[],
      channels:links.map(l=>l.type),links});
  }else{
    forbidden(s.role==='business'&&(!s.onboarded_at||link));
    const org=link?.extra.organization||randomUUID();
    if(link){
      forbidden(link.recipient===s.email&&await oneRow(tx,`SELECT 1 FROM organization_checks o JOIN members m ON m.account_id=o.owner_id
        WHERE o.organization_id=$1 AND o.owner_id=$2 AND o.state<>'restricted' AND m.status='ACTIVE'`,[org,link.account_id]));
    }else await tx.query('INSERT INTO organizations VALUES($1,$2)',[org,text(b.organization,'organization',80)]);
    await tx.query('INSERT INTO memberships VALUES($1,$2) ON CONFLICT DO NOTHING',[id,org]);
    if(!link)await tx.query('INSERT INTO organization_checks(organization_id,owner_id) VALUES($1,$2)',[org,id]);
    if(!s.onboarded_at)await tx.query('UPDATE accounts SET nickname=$2 WHERE id=$1',[id,nickname]);
    s.organization_id=org;
  }
  await tx.query('UPDATE members SET onboarded_at=coalesce(onboarded_at,now()) WHERE account_id=$1',[id]);
}

export async function details(tx,s){
  const rows=async sql=>(await tx.query(sql,[s.account_id])).rows;
  return {channel:s.signup_channel,brand:await brandProfile(tx,s),email:s.email,notifications:s.notifications,
    sessions:await rows('SELECT id,touched_at,expires_at,login_provider FROM login_sessions WHERE account_id=$1 AND expires_at>now() ORDER BY touched_at DESC'),
    current:s.sid,history:await rows('SELECT policy,version,effective_on,accepted,recorded_at FROM consent_events WHERE account_id=$1 ORDER BY id DESC'),
    social:await rows('SELECT provider FROM social_identities WHERE account_id=$1'),
    teams:await rows(`SELECT o.id,o.name,c.state FROM memberships m JOIN organizations o ON o.id=m.organization_id
      JOIN organization_checks c ON o.id=c.organization_id WHERE m.account_id=$1`)};
}

export async function preferences(tx,id,b){
  await tx.query('UPDATE members SET notifications=$2 WHERE account_id=$1',[id,yes(b.notifications,'notifications')]);
  const previous=await oneRow(tx,"SELECT accepted FROM consent_events WHERE account_id=$1 AND policy='marketing' ORDER BY id DESC LIMIT 1",[id]);
  if(previous?.accepted!==yes(b.marketing,'marketing'))await consent(tx,id,'marketing',b.marketing);
}
export async function impacts(tx,id){
  return oneRow(tx,`SELECT
    EXISTS(SELECT FROM applications a LEFT JOIN reviews r ON r.application_id=a.id
      WHERE reviewer_id=$1 AND a.status IN ('applied','selected','reserve') AND r.status IS DISTINCT FROM 'approved') AS activity,
    EXISTS(SELECT FROM reward_redemptions WHERE account_id=$1 AND status='requested') AS rewards,
    coalesce((SELECT sum(amount)::int FROM stamp_ledger WHERE account_id=$1),0) AS stamps,
    EXISTS(SELECT FROM organization_checks WHERE owner_id=$1) AS ownership,
    EXISTS(SELECT FROM privacy_requests WHERE account_id=$1 AND state IN ('received','reviewing')
      UNION ALL SELECT FROM reviewer_cases WHERE reviewer_id=$1 AND state<>'resolved'
      UNION ALL SELECT FROM business_inquiries i JOIN memberships m USING(organization_id)
      WHERE m.account_id=$1 AND i.state<>'closed') AS support,
    EXISTS(SELECT FROM disputes d WHERE d.state IN ('open','investigating') AND
      (d.application_id IN (SELECT id FROM applications WHERE reviewer_id=$1)
      OR d.reviewer_case_id IN (SELECT id FROM reviewer_cases WHERE reviewer_id=$1)
      OR d.campaign_id IN (SELECT campaign_id FROM applications WHERE reviewer_id=$1)
      OR d.inquiry_id IN (SELECT id FROM business_inquiries JOIN memberships USING(organization_id) WHERE account_id=$1))) AS dispute`,[id]);
}
export async function withdraw(tx,id){
  const review=await impacts(tx,id);
  const status=Object.values(review).some(Boolean)?'WITHDRAWAL_PENDING':'WITHDRAWN';
  await tx.query('UPDATE members SET status=$2,withdrawn_at=now(),withdrawal_review=$3 WHERE account_id=$1',[id,status,review]);
  await tx.query('DELETE FROM auth_links WHERE account_id=$1',[id]);
  await consent(tx,id,'marketing',false);
  await audit(tx,id,null,'account.withdraw',id,status,review);
  return {status};
}
