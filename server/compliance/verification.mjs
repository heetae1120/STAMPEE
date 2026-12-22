import {conversion} from '../measurement.mjs';
import {one,audit,notify} from '../records.mjs';
import {choice,text,list,uuid,requireThat,invalid} from '../validation.mjs';
import {address} from '../auth/accounts.mjs';
import {oneRow,forbidden} from '../auth/security.mjs';
import {access,secure,owner,version,rows,open,seal} from './common.mjs';
import {currentPolicy,reviewedPublication} from './policies.mjs';

export function number(input){
  const raw=text(input,'number',12);
  if(!/^\d{3}-\d{2}-\d{5}$|^\d{10}$/.test(raw))invalid('number','사업자등록번호 10자리를 확인하세요.');
  const value=raw.replaceAll('-',''),digits=Array.from(value,Number);
  const sum=[1,3,7,1,3,7,1,3,5].reduce((n,w,i)=>n+w*digits[i],0)+Math.floor(digits[8]*5/10);
  if(/^(\d)\1+$/.test(value)||(sum+digits[9])%10)invalid('number','사업자등록번호 검증 숫자를 확인하세요.');
  return value;
}
function validate(b){
  const info={type:choice(b.type,'type',['company','individual']),number:number(b.number),email:address(b.email)};
  for(const key of ['name','representative','address','industry','category','contact','phone','authority'])
    info[key]=text(b[key],key,key==='address'||key==='authority'?300:80);
  if(!/^[\d -]{9,16}$/.test(info.phone)||!/^0\d{8,10}$/.test(info.phone.replace(/[ -]/g,'')))invalid('phone','담당자 연락처를 확인하세요.');
  info.opened=text(b.opened,'opened',10,false);
  if(info.opened&&(!/^\d{4}-\d{2}-\d{2}$/.test(info.opened)||!Number.isFinite(Date.parse(info.opened))||
    new Date(info.opened).toISOString().slice(0,10)!==info.opened||Date.parse(info.opened)>Date.now()))invalid('opened');
  return info;
}
const editable=['not_started','draft','needs_revision','rejected','reverification_required','verified'];
const key=(org,revision)=>'verification:'+org+':'+revision;
const getCase=async(tx,org,lock=false)=>{
  await one(tx,'SELECT organization_id FROM organization_checks WHERE organization_id=$1'+(lock?' FOR UPDATE':''),[org]);
  return await oneRow(tx,'SELECT * FROM verification_cases WHERE organization_id=$1'+(lock?' FOR UPDATE':''),[org])??
    {organization_id:org,state:'not_started',revision:0,version:0};
};
async function record(tx,actor,c,action,reason){
  const org=c.organization_id;
  await tx.query(`INSERT INTO verification_history(organization_id,revision,state,action,actor_id,message)
    VALUES($1,$2,$3,$4,$5,$6)`,[org,c.revision,c.state,action,actor.id,reason?seal(tx,'reason:'+org,reason):null]);
  if(action==='submit'||action==='approve'){
    const {owner_id}=await one(tx,'SELECT owner_id FROM organization_checks WHERE organization_id=$1',[org]);
    await conversion(tx,owner_id,action==='submit'?'business_verification_submitted':'business_verification_complete',{key:org+':'+c.revision});
  }
  if(actor.role==='admin'&&['approve','reject','revise','suspend','revoke','recheck'].includes(action)){
    const {owner_id}=await one(tx,'SELECT owner_id FROM organization_checks WHERE organization_id=$1',[org]);
    await notify(tx,owner_id,'verification',org,'사업자 인증 상태가 변경됐어요. 검수 결과를 확인하세요.','check:'+org+':'+c.version);
  }
  await audit(tx,actor.id,null,'verification.'+action,org,'인증 단계 처리',{state:c.state,revision:c.revision,requestId:tx.requestId});
}
// A new application must not silently rely on seeded or superseded terms.
export async function verificationPolicy(tx){
  const doc=await currentPolicy(tx,'verification');
  if(tx.runtime?.hosted&&tx.mode==='production'){
    const approval=await reviewedPublication(tx,'verification',doc.version);
    requireThat(approval&&!/^(test|draft|dev)/i.test(doc.version),'사업자 정보 처리 기준을 검토 중입니다.',503,'POLICIES_PENDING');
  }
  return doc;
}
export async function save({tx,actor,b}){
  const org=owner(tx,actor),c=await getCase(tx,org,true);
  version(c,b);
  requireThat(editable.includes(c.state),'검수 상태를 먼저 확인해 주세요.');
  await verificationPolicy(tx);
  const info=validate(b),revision=c.revision+1;
  const files=list(b.files??[],'files',uuid,4);
  const found=await rows(tx,'SELECT id FROM private_evidence WHERE id=ANY($1::uuid[]) AND organization_id=$2 AND deleted_at IS NULL FOR UPDATE',[files,org]);
  forbidden(found.length===files.length);
  const fp=tx.vault.fingerprint(info.number);
  const old=await oneRow(tx,'SELECT payload,files FROM verification_versions WHERE organization_id=$1 AND revision=$2',[org,c.revision]);
  const prior=old&&open(tx,key(org,c.revision),old.payload);
  const changes=Object.keys(info).filter(k=>info[k]!==prior?.[k]);
  const recheck=c.state==='verified';
  if(old&&old.files.join()!==files.join())changes.push('files');
  if(recheck)requireThat(b.recheck===true,'승인 자료 변경 시 재검수가 필요합니다.');
  const saved=await one(tx,`INSERT INTO verification_cases(organization_id,state,version,revision,claims,review_open)
    VALUES($1,'draft',1,$2,$3,$4) ON CONFLICT(organization_id) DO UPDATE SET state='draft',
    version=verification_cases.version+1, revision=$2,claims=$3,updated_at=now(),review_open=verification_cases.review_open OR $4
    RETURNING *`,[org,revision,changes,recheck]);
  if(recheck)await tx.query("UPDATE organization_checks SET state='pending' WHERE organization_id=$1",[org]);
  await tx.query(`INSERT INTO verification_versions(organization_id,revision,payload,business_type,fingerprint,files,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[org,revision,seal(tx,key(org,revision),info),info.type,fp,files,actor.id]);
  await record(tx,actor,saved,recheck?'change':'save');
  return {revision,state:saved.state,version:saved.version,changes};
}
export async function submit({tx,actor,b}){
  const org=owner(tx,actor),c=await getCase(tx,org,true);
  version(c,b);
  requireThat(c.state==='draft','저장한 초안만 제출할 수 있어요.');
  await tx.exec('LOCK TABLE policy_versions IN SHARE MODE');
  const policy=await verificationPolicy(tx);
  requireThat(b.consent===true&&b.policy===policy.version,'최신 사업자 정보 처리 안내에 동의해 주세요.',422,'CONSENT');
  const v=await one(tx,'SELECT * FROM verification_versions WHERE organization_id=$1 AND revision=$2',[org,c.revision]);
  const files=await rows(tx,'SELECT purpose FROM private_evidence WHERE id=ANY($1) AND organization_id=$2 AND deleted_at IS NULL FOR SHARE',[v.files,org]);
  requireThat(files.length===v.files.length&&files.some(f=>f.purpose==='certificate'),'등록증 증빙을 첨부해 주세요.',422,'EVIDENCE');
  const claim=await oneRow(tx,`INSERT INTO verification_claims VALUES($1,$2,now()) ON CONFLICT(fingerprint)
    DO UPDATE SET fingerprint=excluded.fingerprint WHERE verification_claims.organization_id=excluded.organization_id RETURNING organization_id`,[v.fingerprint,org]);
  requireThat(claim,'중복 확인이 필요합니다. 기존 조직 초대 또는 고객지원 검토를 요청해 주세요.',409,'CLAIM');
  await tx.query('UPDATE verification_versions SET submitted_by=$3,consent_version=$4,consent_at=now() WHERE organization_id=$1 AND revision=$2',
    [org,c.revision,actor.id,policy.version]);
  const saved=await one(tx,`UPDATE verification_cases SET state='submitted',version=version+1,submitted_at=now(),updated_at=now(),decision_at=NULL
    WHERE organization_id=$1 RETURNING *`,[org]);
  await tx.query("UPDATE admin_work_items SET status='open',snoozed_until=NULL,version=version+1 WHERE kind='verification' AND target=$1",[org]);
  await record(tx,actor,saved,'submit');
  return {state:saved.state,version:saved.version};
}
const transitions={
  submitted:{start:'under_review'},
  under_review:{revise:'needs_revision',approve:'verified',reject:'rejected'},
  verified:{suspend:'suspended',revoke:'revoked',recheck:'reverification_required'},
  suspended:{revoke:'revoked',recheck:'reverification_required'},
  reverification_required:{revoke:'revoked'},
  revoked:{recheck:'reverification_required'}
};
export async function decide({tx,actor,b,m}){
  secure(tx);
  const org=uuid(m[1]),c=await getCase(tx,org,true);
  version(c,b);
  const action=choice(b.action,'action',['start','revise','approve','reject','suspend','revoke','recheck','note','resolve']);
  const reason=text(b.reason,'reason',500,action!=='start');
  if(action==='note'||action==='resolve'){
    requireThat(c.version&& (action==='note'||c.review_open),'검토할 사안이 없습니다.');
    if(action==='resolve')await tx.query('UPDATE verification_cases SET review_open=false,version=version+1 WHERE organization_id=$1',[org]);
    await record(tx,actor,c,action,reason);
    return {ok:true};
  }
  const state=transitions[c.state]?.[action];
  requireThat(state&&b.revision===c.revision,'해당 신청 버전에서 처리할 수 없는 단계입니다.',409,'TRANSITION');
  const v=await one(tx,'SELECT * FROM verification_versions WHERE organization_id=$1 AND revision=$2 AND submitted_by IS NOT NULL',[org,c.revision]);
  if(action==='approve'){
    forbidden(await oneRow(tx,`SELECT 1 FROM organization_checks o JOIN members m ON m.account_id=o.owner_id
      WHERE o.organization_id=$1 AND o.state='pending' AND m.status='ACTIVE'`,[org]));
    requireThat(b.certificate===true&&b.authority===true&&b.duplicate===true,'증빙, 운영 권한, 중복 여부를 모두 확인하세요.',422);
    forbidden(await oneRow(tx,'SELECT 1 FROM verification_claims WHERE fingerprint=$1 AND organization_id=$2',[v.fingerprint,org]));
    await tx.exec('LOCK TABLE policy_versions IN SHARE MODE');
    requireThat(v.consent_version===(await verificationPolicy(tx)).version,
      '정보 처리 안내가 변경됐어요. 보완을 요청하고 새 동의를 받으세요.',409,'STALE_CONSENT');
    const evidence=await oneRow(tx,`SELECT f.id FROM sensitive_access a JOIN private_evidence f ON a.target=f.id::text
      WHERE a.actor_id=$1 AND f.id=ANY($2::uuid[]) AND f.organization_id=$4 AND f.purpose='certificate' AND f.deleted_at IS NULL
        AND a.purpose='evidence.download' AND a.outcome='success' AND a.created_at>=$3
      ORDER BY a.created_at DESC LIMIT 1 FOR SHARE OF f`,[actor.id,v.files,c.submitted_at,org]);
    forbidden(evidence);
    const checks=await rows(tx,`SELECT DISTINCT ON(operation) id,operation,provider,result FROM verification_lookups
      WHERE organization_id=$1 AND revision=$2 ORDER BY operation,checked_at DESC,id DESC`,[org,c.revision]);
    for(const check of checks){
      const ok=check.operation==='status'?'active':'match';
      const valid=check.provider==='nts'&&check.result===ok||
        !tx.runtime?.hosted&&tx.mode==='test'&&check.provider==='mock'&&check.result==='mock_'+ok;
      requireThat(valid,'조회 결과를 확인한 뒤 다시 조회하거나 보완을 요청하세요.',409,'LOOKUP_REVIEW');
    }
    await tx.query(`INSERT INTO verification_approvals(organization_id,revision,actor_id,certificate_id,
      consent_version,status_lookup,validation_lookup) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [org,c.revision,actor.id,evidence.id,v.consent_version,checks.find(x=>x.operation==='status')?.id,
        checks.find(x=>x.operation==='validate')?.id]);
    await tx.query('DELETE FROM verification_claims WHERE organization_id=$1 AND fingerprint<>$2',[org,v.fingerprint]);
  }
  if(action==='reject'&&!c.review_open)await tx.query('DELETE FROM verification_claims WHERE organization_id=$1',[org]);
  const updated=await one(tx,`UPDATE verification_cases SET state=$2,version=version+1,updated_at=now(),decision_at=now(),
    review_open=review_open OR $3 WHERE organization_id=$1 RETURNING *`,[org,state,['suspend','revoke','recheck'].includes(action)]);
  await tx.query('UPDATE organization_checks SET state=$2 WHERE organization_id=$1',[org,state==='verified'?'verified':'pending']);
  await record(tx,actor,updated,action,reason);
  return {state,version:updated.version};
}

export async function detail({tx,actor,m}){
  secure(tx);
  const admin=actor.role==='admin',org=admin?uuid(m[1]):owner(tx,actor);
  const c=await getCase(tx,org);
  if(admin)forbidden(await oneRow(tx,'SELECT 1 FROM verification_versions WHERE organization_id=$1 AND submitted_by IS NOT NULL',[org]));
  const versions=await rows(tx,`SELECT revision,payload,files,consent_at,consent_version,created_at FROM verification_versions
    WHERE organization_id=$1 AND ($2=false OR submitted_by IS NOT NULL) ORDER BY revision DESC`,[org,admin]);
  for(const v of versions){
    v.info=open(tx,key(org,v.revision),v.payload);
    delete v.payload;
  }
  const files=await rows(tx,`SELECT id,purpose,size_bytes,created_at,held FROM private_evidence WHERE organization_id=$1
    AND deleted_at IS NULL AND ($2=false OR id=ANY($3::uuid[])) ORDER BY created_at DESC`,[org,admin,versions.flatMap(v=>v.files)]);
  const history=await rows(tx,`SELECT revision,state,action,message,actor_id,created_at FROM verification_history
    WHERE organization_id=$1 AND ($2 OR action NOT IN ('note','resolve')) ORDER BY created_at DESC`,[org,admin]);
  for(const row of history){
    row.message=open(tx,'reason:'+org,row.message);
    if(!admin)delete row.actor_id;
  }
  // Keep prior submissions and protection cases readable when new intake is paused.
  const policy=await currentPolicy(tx,'verification');
  const extra=admin?{
    currentConsent:policy.version,
    approvals:await rows(tx,`SELECT revision,recorded_at,consent_version,status_lookup IS NOT NULL AS status_checked,
      validation_lookup IS NOT NULL AS identity_checked FROM verification_approvals WHERE organization_id=$1 ORDER BY revision DESC`,[org]),
    impact:await one(tx,`SELECT count(DISTINCT c.id)::int AS campaigns,count(a.id)::int AS applications
      FROM campaigns c LEFT JOIN applications a ON a.campaign_id=c.id
      WHERE c.organization_id=$1 AND c.state IN ('scheduled','open','closed','selecting','experiencing','reviewing')`,[org]),
    checks:await rows(tx,'SELECT revision,provider,operation,result,checked_at FROM verification_lookups WHERE organization_id=$1 ORDER BY checked_at DESC',[org]),
    matches:await rows(tx,`SELECT true AS duplicate FROM verification_versions v JOIN verification_versions me
      ON v.fingerprint=me.fingerprint WHERE me.organization_id=$1 AND me.revision=$2 AND v.organization_id<>$1 GROUP BY v.organization_id`,[org,versions[0].revision]),
    events:await rows(tx,"SELECT actor_id,action,created_at FROM audit_events WHERE target=$1 AND action LIKE 'verification.%' ORDER BY created_at DESC",[org]),
    provider:tx.registry.name
  }:{policy};
  await access(tx,actor.id,org,'verification.view');
  return {...c,versions,files,history,...extra};
}
export async function queue({tx,actor,query}){
  secure(tx);
  const items=await rows(tx,`SELECT c.organization_id,c.state,c.version,v.revision,c.submitted_at,c.review_open,
    v.payload,v.business_type,v.fingerprint,w.assignee_id,u.nickname AS assignee,
    (SELECT count(*)::int FROM verification_versions r WHERE r.organization_id=c.organization_id AND submitted_by IS NOT NULL) AS submissions,
    (c.state IN ('submitted','under_review') AND c.submitted_at<now()-interval '48 hours') AS delayed
    FROM verification_cases c JOIN LATERAL (SELECT * FROM verification_versions
      WHERE organization_id=c.organization_id AND submitted_by IS NOT NULL ORDER BY revision DESC LIMIT 1) v ON true
    LEFT JOIN admin_work_items w ON w.kind='verification' AND w.target=c.organization_id LEFT JOIN accounts u ON u.id=w.assignee_id
    WHERE (v.revision=c.revision OR c.review_open) ORDER BY c.updated_at DESC`);
  const fingerprint=query.get('number')?tx.vault.fingerprint(number(query.get('number'))):null;
  await access(tx,actor.id,'verification','verification.list');
  return {provider:tx.registry.name,items:items.filter(v=>
    (!query.get('protection')||v.review_open)&&(!fingerprint||fingerprint===v.fingerprint)&&(!query.get('state')||query.get('state')===v.state)&&
    (!query.get('type')||query.get('type')===v.business_type)&&(!query.get('delayed')||v.delayed)&&
    (!query.get('assignee')||v.assignee?.includes(query.get('assignee')))&&
    (!query.get('day')||new Date(+new Date(v.submitted_at)+32400000).toISOString().startsWith(query.get('day'))))
    .map(({payload,fingerprint,...v})=>{
      const info=open(tx,key(v.organization_id,v.revision),payload);
      return {...v,name:info.name,ending:info.number.slice(-4)};
    }).filter(v=>v.name.includes(query.get('name')||''))};
}
export async function lookup({tx,actor,m,b}){
  secure(tx);
  const org=uuid(m[1]),c=await getCase(tx,org,true);
  version(c,b);
  requireThat(['submitted','under_review','verified'].includes(c.state),'제출된 신청 또는 승인된 자료만 조회할 수 있어요.');
  const v=await one(tx,'SELECT payload FROM verification_versions WHERE organization_id=$1 AND revision=$2 AND submitted_by IS NOT NULL',[org,c.revision]);
  const info=open(tx,key(org,c.revision),v.payload);
  const operation=choice(b.operation,'operation',['status','validate']);
  requireThat(operation!=='validate'||info.opened,'진위 조회에는 개업일이 필요합니다.',422);
  const result=await tx.registry.lookup(operation,info);
  await tx.query('INSERT INTO verification_lookups(organization_id,revision,provider,operation,result,actor_id,checked_at) VALUES($1,$2,$3,$4,$5,$6,clock_timestamp())',
    [org,c.revision,tx.registry.name,operation,result,actor.id]);
  const protection=c.state==='verified'&&['closed','paused','mismatch','mock_closed','mock_paused','mock_mismatch'].includes(result);
  await tx.query(`UPDATE verification_cases SET version=version+1,updated_at=now(),
    review_open=review_open OR $2 WHERE organization_id=$1`,[org,protection]);
  await access(tx,actor.id,org,'verification.lookup',result);
  return {provider:tx.registry.name,result};
}
