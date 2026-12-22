import {one} from '../records.mjs';
import {requireThat,choice,yes,integer,text,uuid} from '../validation.mjs';
import {forbidden} from '../auth/security.mjs';
import {access,secure,rows,seal,open,version} from './common.mjs';
import {licenses} from './campaigns.mjs';
import {erase} from './evidence.mjs';

function self(tx,actor){
  secure(tx);
  forbidden(actor.role!=='admin');
  return actor.id;
}
async function requests(tx,id){
  const records=await rows(tx,'SELECT * FROM privacy_requests WHERE ($1::text IS NULL OR account_id=$1) ORDER BY created_at DESC',[id]);
  return records.map(r=>({id:r.id,kind:r.kind,state:r.state,created_at:r.created_at,version:r.version,
    account:id?undefined:r.account_id,message:open(tx,r.id,r.message),response:open(tx,r.id,r.response)}));
}
export async function privacy({tx,actor}){
  const id=self(tx,actor);
  await access(tx,id,id,'privacy.view');
  return {requests:await requests(tx,id),reviews:await licenses(tx,id)};
}
export async function request({tx,actor,b}){
  const id=self(tx,actor);
  const kind=choice(b.kind,'kind',['access','correct','delete','question','export']);
  if(['delete','export'].includes(kind))await tx.reauthenticate(b.current);
  const item=await one(tx,'SELECT gen_random_uuid() AS id');
  await tx.query('INSERT INTO privacy_requests(id,account_id,kind,message) VALUES($1,$2,$3,$4)',
    [item.id,id,kind,seal(tx,item.id,text(b.message,'message',1000))]);
  await access(tx,id,item.id,'privacy.request.'+kind);
  return item;
}
export async function exportSelf({tx,actor,b}){
  const id=self(tx,actor);
  await tx.reauthenticate(b.current);
  const own=sql=>rows(tx,sql,[id]);
  const result={
    account:await one(tx,'SELECT a.nickname,a.created_at,m.email,m.role,m.notifications FROM accounts a JOIN members m ON a.id=m.account_id WHERE a.id=$1',[id]),
    brand:actor.role==='business'&&actor.owner?
      (await own('SELECT p.organization_id,p.sealed FROM brand_profiles p JOIN organization_checks o USING(organization_id) WHERE owner_id=$1'))
        .map(r=>open(tx,'brand:'+r.organization_id,r.sealed)):undefined,
    profile:await own('SELECT preferences FROM reviewer_profiles WHERE account_id=$1'),
    consents:await own('SELECT policy,version,accepted,effective_on,recorded_at FROM consent_events WHERE account_id=$1 ORDER BY id'),
    applications:await own('SELECT status,channel,channel_url,message,plan,availability,created_at FROM applications WHERE reviewer_id=$1'),
    reviews:await licenses(tx,id),
    stamps:await own('SELECT amount,created_at FROM stamp_ledger WHERE account_id=$1'),
    rewards:await own('SELECT item_name,cost,status FROM reward_redemptions WHERE account_id=$1')
  };
  await access(tx,id,id,'privacy.export');
  return result;
}
export async function manage({tx,actor}){
  secure(tx);
  await access(tx,actor.id,'privacy','privacy.queue');
  return {requests:await requests(tx,null),consents:await rows(tx,'SELECT account_id,policy,version,accepted,recorded_at FROM consent_events ORDER BY id DESC LIMIT 200'),
    log:await rows(tx,'SELECT * FROM sensitive_access ORDER BY created_at DESC LIMIT 200')};
}
export async function handle({tx,actor,b,m}){
  secure(tx);
  const id=uuid(m[1]),row=await one(tx,'SELECT * FROM privacy_requests WHERE id=$1 FOR UPDATE',[id]);
  version(row,b);
  requireThat(['received','reviewing'].includes(row.state),'이미 처리한 요청입니다.');
  const state=choice(b.state,'state',['reviewing','answered','denied']);
  await tx.query('UPDATE privacy_requests SET state=$2,response=$3,handled_by=$4,version=version+1,updated_at=now() WHERE id=$1',
    [id,state,seal(tx,id,text(b.response,'response',1000)),actor.id]);
  await access(tx,actor.id,id,'privacy.'+row.kind+'.'+state);
  return {ok:true};
}

const sources={
  unverified:"SELECT a.created_at AS ts FROM accounts a JOIN members m ON a.id=m.account_id WHERE m.status='EMAIL_UNVERIFIED'",
  withdrawn:"SELECT withdrawn_at AS ts FROM members WHERE status='WITHDRAWN'",
  shipping:"SELECT updated_at AS ts FROM operations WHERE shipping IS NOT NULL AND state='completed'",
  support:"SELECT created_at AS ts FROM reviewer_cases WHERE state='resolved' UNION ALL SELECT created_at FROM business_inquiries WHERE state='closed'",
  disputes:"SELECT resolved_at AS ts FROM disputes WHERE state IN ('resolved','dismissed')",
  campaigns:"SELECT created_at AS ts FROM campaigns WHERE state IN ('archived','cancelled')",
  audit:'SELECT created_at AS ts FROM audit_events',orders:'SELECT NULL::timestamptz AS ts WHERE false'
};
export async function retentionList({tx}){
  secure(tx);
  return rows(tx,'SELECT DISTINCT ON(category) * FROM retention_rules ORDER BY category,version DESC');
}
async function candidates(tx,rule){
  if(rule.hold||!rule.days)return {ids:[],count:0};
  if(rule.category!=='evidence'){
    const r=await one(tx,'SELECT count(*)::int AS n FROM ('+sources[rule.category]+") q WHERE ts<now()-$1*interval '1 day'",[rule.days]);
    return {ids:[],count:r.n};
  }
  // Only abandoned, unattached evidence has a destruction executor. All submitted material is protected.
  const values=await rows(tx,`SELECT id FROM private_evidence e WHERE NOT held AND deleted_at IS NULL
    AND created_at<now()-$1*interval '1 day' AND NOT EXISTS(SELECT FROM verification_versions WHERE e.id=ANY(files))
    AND NOT EXISTS(SELECT FROM business_inquiries WHERE organization_id=e.organization_id AND state<>'closed')
    AND NOT EXISTS(SELECT FROM disputes d WHERE d.state IN ('open','investigating'))
    AND NOT EXISTS(SELECT FROM privacy_requests r WHERE r.account_id=e.created_by AND r.state IN ('received','reviewing'))
    ORDER BY id FOR UPDATE`,[rule.days]);
  return {ids:values.map(v=>v.id),count:values.length};
}
export async function retention({tx,actor,b}){
  secure(tx);
  const category=choice(b.category,'category',[...Object.keys(sources),'evidence']);
  const action=choice(b.action,'action',['draft','approve','preview','execute','hold','retry']);
  const r=await one(tx,'SELECT * FROM retention_rules WHERE category=$1 ORDER BY version DESC LIMIT 1 FOR UPDATE',[category]);
  version(r,b);
  await access(tx,actor.id,category,'retention.'+action);
  if(action==='draft'){
    const rule=await one(tx,`INSERT INTO retention_rules(category,version,purpose,basis,days,condition,method,hold,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING version`,
      [category,r.version+1,text(b.purpose,'purpose',200),text(b.basis,'basis',300),integer(b.days,'days',1,36500),
        text(b.condition,'condition',300),category==='evidence'?'미사용 가상 증빙 삭제':'수동 검토',yes(b.hold,'hold'),actor.id]);
    return rule;
  }
  if(action==='preview'){
    const {ids,count}=await candidates(tx,r);
    const result=await one(tx,'INSERT INTO retention_runs(category,version,actor_id,candidates) VALUES($1,$2,$3,$4) RETURNING id',[category,r.version,actor.id,ids]);
    return {...result,count,method:r.method,held:r.hold};
  }
  forbidden(tx.mode==='test');
  if(action==='approve'){
    requireThat(r.days&&!r.approved_by,'검토할 초안이 없습니다.');
    await tx.query('UPDATE retention_rules SET approved_by=$3 WHERE category=$1 AND version=$2',[category,r.version,actor.id]);
    return {ok:true};
  }
  forbidden(category==='evidence');
  if(action==='hold'){
    const file=await one(tx,'UPDATE private_evidence SET held=$2 WHERE id=$1 AND deleted_at IS NULL RETURNING id',[uuid(b.id),yes(b.held,'held')]);
    await access(tx,actor.id,file.id,'retention.hold.'+b.held);
    return file;
  }
  if(action==='retry'){
    const files=await rows(tx,'SELECT * FROM private_evidence WHERE deleted_at IS NOT NULL AND size_bytes>0 FOR UPDATE');
    return erase(tx,actor,files);
  }
  forbidden(r.approved_by&&!r.hold&&b.confirm===true);
  const run=await one(tx,`SELECT * FROM retention_runs WHERE id=$1 AND category=$2 AND version=$3 AND actor_id=$4
    AND created_at>now()-interval '10 minutes' FOR UPDATE`,[uuid(b.id),category,r.version,actor.id]);
  requireThat(!run.executed_at,'이미 실행했습니다.');
  const {ids}=await candidates(tx,r);
  requireThat(ids.length&&JSON.stringify(ids)===JSON.stringify(run.candidates),'대상 변경 또는 비어 있음. 다시 미리보기 하세요.');
  await tx.query('UPDATE retention_runs SET executed_at=now() WHERE id=$1',[run.id]);
  return erase(tx,actor,await rows(tx,'SELECT * FROM private_evidence WHERE id=ANY($1::uuid[])',[ids]));
}
