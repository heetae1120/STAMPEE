import {decisionBook,decisionSnapshot,requirementsFor} from './decisions.mjs';
import {betaDrafts,unfinished} from './beta-drafts.mjs';
import {one,audit} from '../records.mjs';
import {requireThat,choice,text,yes,channels} from '../validation.mjs';
import {rows,secure,access} from './common.mjs';
import {requirePermission} from '../admin-permissions.mjs';

const columns='policy,version,title,body,audience,impact,effective_on::text,previous,published_at,created_at';
const effective="status='published' AND (effective_on<=(now() AT TIME ZONE 'Asia/Seoul')::date OR created_by IS NULL)";
export const currentPolicy=(tx,name)=>one(tx,'SELECT '+columns+' FROM policy_versions WHERE '+effective+
  ' AND policy=$1 ORDER BY published_at DESC LIMIT 1',[name]);
export const catalog=tx=>rows(tx,'SELECT DISTINCT ON(policy) '+columns+' FROM policy_versions WHERE '+effective+' ORDER BY policy,published_at DESC');
export const archive=tx=>rows(tx,"SELECT "+columns+" FROM policy_versions WHERE status='published' ORDER BY policy,published_at DESC");
// Same effective versions as the signup form. Return no policy text or author information.
export async function reviewedPublication(tx,name,version){
  const [row]=await rows(tx,`SELECT a.decisions FROM policy_actions a JOIN policy_versions p USING(policy,version)
    WHERE a.policy=$1 AND a.version=$2 AND a.action='publish' AND p.status='published'
      AND p.created_by<>p.approved_by`,[name,version]);
  return !!row&&requirementsFor(name).every(k=>Number.isInteger(row.decisions[k])&&row.decisions[k]>0);
}
export async function signupReview(tx,versions,strict=tx.mode==='production'){
  const names=['service','privacy','marketing'];
  const docs=await rows(tx,`SELECT DISTINCT ON(policy) policy,version,
    audience='all' AND approved_by IS NOT NULL AND created_by IS NOT NULL
    AND effective_on<=(now() AT TIME ZONE 'Asia/Seoul')::date AS approved
    FROM policy_versions WHERE ${effective} AND policy=ANY($1::text[]) ORDER BY policy,published_at DESC`,[names]);
  if(strict)for(const doc of docs)doc.approved=doc.approved&&await reviewedPublication(tx,doc.policy,doc.version);
  return names.map(policy=>{
    const doc=docs.find(d=>d.policy===policy);
    return {policy,ready:!!doc?.approved&&!/^(test|dev|draft)/i.test(doc.version)&&(!versions||versions[policy]===doc.version)};
  });
}
// Payment and refund terms do not govern a listing without a sale.
export async function recruitmentPolicies(tx,hosted){
  const names=['service','campaign','brand'];
  const docs=await rows(tx,`SELECT DISTINCT ON(policy) policy,version,
    approved_by IS NOT NULL AND created_by IS NOT NULL AS approved
    FROM policy_versions WHERE ${effective} AND policy=ANY($1::text[]) ORDER BY policy,published_at DESC`,[names]);
  if(docs.length!==names.length||hosted&&docs.some(d=>!d.approved||/^(test|dev|draft)/i.test(d.version)))return null;
  if(tx.mode==='production')for(const d of docs)if(!await reviewedPublication(tx,d.policy,d.version))return null;
  return docs;
}
export async function signupPolicies(tx){
  const docs=(await catalog(tx)).filter(p=>['service','privacy','marketing'].includes(p.policy));
  requireThat(docs.length===3,'필수 정책을 확인할 수 없습니다.',503);
  return {docs,version:docs.every(p=>p.version==='test-09b')?'test-09b':docs.map(p=>p.version).join('|')};
}
export async function pending(tx,id,role){
  if(role==='admin')return [];
  const docs=await rows(tx,`SELECT DISTINCT ON(policy) ${columns} FROM policy_versions WHERE ${effective}
    AND impact='reconsent' AND audience IN ('all',$1) ORDER BY policy,published_at DESC`,[role]);
  const accepted=await rows(tx,`SELECT DISTINCT ON(e.policy) e.policy,e.accepted,p.published_at FROM consent_events e JOIN policy_versions p USING(policy,version)
    WHERE account_id=$1 ORDER BY e.policy,e.id DESC`,[id]);
  const needed=docs.filter(d=>!accepted.some(e=>e.policy===d.policy&&e.accepted&&+new Date(e.published_at)>=+new Date(d.published_at)));
  if(!needed.length)return [];
  return (await catalog(tx)).filter(p=>needed.some(n=>n.policy===p.policy));
}
export async function recordConsent(tx,id,name,accepted,doc){
  const p=doc??await currentPolicy(tx,name);
  await tx.query('INSERT INTO consent_events(account_id,policy,version,effective_on,accepted) VALUES($1,$2,$3,$4,$5)',[id,name,p.version,p.effective_on,accepted]);
}
export async function reaccept(tx,s,b){
  const docs=await pending(tx,s.account_id,s.role);
  requireThat(b.accepted===true&&docs.length&&docs.every(d=>b.versions?.[d.policy]===d.version),'최신 정책과 필수 동의를 확인해 주세요.',422,'CONSENT');
  for(const d of docs)await recordConsent(tx,s.account_id,d.policy,true,d);
  await access(tx,s.account_id,s.account_id,'policy.reconsent');
  return {ok:true};
}
export async function listPolicies({tx}){
  secure(tx);
  const policies=await rows(tx,`SELECT p.*,p.effective_on::text AS effective,
    (p.effective_on>(now() AT TIME ZONE 'Asia/Seoul')::date AND p.status='published' AND p.created_by IS NOT NULL) AS scheduled,
    COALESCE(a.revision,CASE WHEN p.status='draft' THEN 1 ELSE 0 END) AS revision,a.decisions
    FROM policy_versions p LEFT JOIN LATERAL (SELECT revision,decisions FROM policy_actions
      WHERE policy=p.policy AND version=p.version ORDER BY revision DESC LIMIT 1) a ON true
    ORDER BY p.created_at DESC,p.policy`);
  return {betaDrafts:tx.runtime?.privateBeta?betaDrafts:undefined,book:await decisionBook(tx),
    strict:tx.runtime?.mode==='production',
    policies:policies.map(p=>({...p,requirements:requirementsFor(p.policy)})),
    rules:await channelRules(tx)};
}
export async function editPolicy({tx,actor,b}){
  secure(tx);
  const action=choice(b.action,'action',['draft','approve','publish']);
  requirePermission(actor,action==='draft'?'policy.manage':'policy.publish');
  const name=text(b.policy,'policy',60),v=text(b.version,'version',40);
  requireThat(/^[a-z0-9_-]+$/i.test(v),'영문, 숫자, 밑줄, 하이픈을 사용하세요.',422);
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['policy:'+name]);
  const previous=await one(tx,"SELECT *,effective_on::text AS day FROM policy_versions WHERE policy=$1 AND status='published' ORDER BY published_at DESC LIMIT 1",[name]);
  const [last]=await rows(tx,'SELECT * FROM policy_actions WHERE policy=$1 AND version=$2 ORDER BY revision DESC LIMIT 1',[name,v]);
  // Drafts carried over from 038 have no action log. Reserve zero for unused version names.
  const legacy=!last&&(await rows(tx,"SELECT 1 FROM policy_versions WHERE policy=$1 AND version=$2 AND status='draft'",[name,v])).length>0;
  const revision=last?.revision??(legacy?1:0);
  const strict=tx.runtime?.mode==='production';
  let decisions={};
  const checkRevision=()=>requireThat(revision===(b.revision??0),'다른 변경이 있어요. 문서를 새로고침하세요.',409,'VERSION_CONFLICT');
  if(action==='draft'){
    checkRevision();
    if(b.fromBetaTemplate===true){
      requireThat(tx.runtime?.privateBeta&&betaDrafts.some(d=>d.policy===name),'베타 검토 문서를 확인하세요.',403);
      requireThat(!(await rows(tx,'SELECT 1 FROM policy_versions WHERE policy=$1 AND version=$2',[name,v])).length,
        '이미 사용 중인 버전이에요. 문서 이력에서 기존 초안을 수정하세요.',409,'VERSION_CONFLICT');
    }
    const impact=choice(b.impact,'impact',name==='marketing'?['optional']:['notice','preserve','reconsent']);
    const day=text(b.effective,'effective',10);
    requireThat(/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day,'시행일을 확인하세요.',422);
    requireThat(!previous.created_by||day>=previous.day,
      '이전 게시본보다 시행일이 빠를 수 없어요.',409,'POLICY_ORDER');
    const result=await tx.query(`INSERT INTO policy_versions(policy,version,title,body,audience,impact,status,effective_on,previous,reason,created_by)
      VALUES($1,$2,$3,$4,$5,$6,'draft',$7,$8,$9,$10)
      ON CONFLICT(policy,version) DO UPDATE SET title=excluded.title,body=excluded.body,impact=excluded.impact,
      effective_on=excluded.effective_on,previous=excluded.previous,reason=excluded.reason,created_by=excluded.created_by WHERE policy_versions.status='draft' RETURNING version`,
      [name,v,text(b.title,'title',120),text(b.body,'body',20000),previous.audience,impact,day,previous.version,text(b.reason,'reason',500),actor.id]);
    requireThat(result.rows.length,'이미 승인되었거나 게시된 버전입니다.');
  }else{
    const row=await one(tx,'SELECT *,effective_on::text AS day FROM policy_versions WHERE policy=$1 AND version=$2 FOR UPDATE',[name,v]);
    requireThat(!unfinished(row),'이중 대괄호로 표시한 미확정 항목을 모두 검토해 주세요.',409,'POLICY_INCOMPLETE');
    requireThat(row.previous===previous.version,'기준 버전이 변경됐습니다.');
    requireThat(!previous.created_by||row.day>=previous.day,
      '이전 게시본보다 시행일이 빠를 수 없어요.',409,'POLICY_ORDER');
    // Existing local scripts send the entire reviewed text. Browser and hosted writes pin a revision.
    const exact=!tx.runtime?.hosted&&b.revision===undefined&&row.body===b.body&&row.title===b.title&&
      row.impact===b.impact&&row.reason===b.reason&&row.day===b.effective;
    if(!exact)checkRevision();
    if(strict){
      requireThat(!/^(test|draft|dev)/i.test(v)&&!/미확정|검토 중|미정/.test(row.body),'공개 문안과 버전을 확인하세요.',409,'POLICY_INCOMPLETE');
      requireThat(row.created_by!==actor.id||action==='publish','다른 담당자가 승인해야 합니다.',403,'SEPARATION');
    }
    if(strict||b.bindDecisions===true||Object.keys(last?.decisions??{}).length){
      decisions=await decisionSnapshot(tx,name);
      if(strict||b.expectedDecisions)requireThat(Object.entries(decisions).every(([k,n])=>b.expectedDecisions?.[k]===n),
        '검토 중 운영 기준이 바뀌었습니다. 다시 확인하세요.',409,'DECISIONS_CHANGED');
      if(action==='publish'){
        requireThat(last?.action==='approve'&&Object.entries(decisions).every(([k,n])=>last.decisions[k]===n)&&
          (!strict||row.created_by!==row.approved_by),'운영 기준이 변경됐습니다. 새 문서 버전을 검토하세요.',409,'DECISIONS_CHANGED');
      }
    }
    if(action==='approve'){
      requireThat(row.status==='draft','초안만 승인할 수 있습니다.');
      await tx.query("UPDATE policy_versions SET status='approved',approved_by=$3 WHERE policy=$1 AND version=$2",[name,v,actor.id]);
    }else{
      requireThat(row.status==='approved'&&row.approved_by,'승인 후 게시하세요.');
      await tx.query("UPDATE policy_versions SET status='published',published_at=clock_timestamp() WHERE policy=$1 AND version=$2",[name,v]);
      await tx.query(`INSERT INTO notifications(id,account_id,kind,subject,message,dedupe_key)
        SELECT gen_random_uuid(),account_id,'policy',$1,$2,'policy:'||$1||':'||$3||':'||account_id FROM members
        WHERE status='ACTIVE' AND role<>'admin' AND ($4='all' OR role=$4) ON CONFLICT DO NOTHING`,
        [name,row.title+' 개정 안내 · 정책에서 시행일과 내용을 확인하세요.',v,row.audience]);
    }
  }
  await tx.query(`INSERT INTO policy_actions(policy,version,revision,action,actor_id,decisions)
    VALUES($1,$2,$3,$4,$5,$6)`,[name,v,revision+1,action,actor.id,decisions]);
  await audit(tx,actor.id,null,'policy.'+action,name,'정책 버전 변경',{version:v,revision:revision+1,requestId:tx.requestId});
  return {ok:true,revision:revision+1};
}
export const channelRules=tx=>rows(tx,'SELECT DISTINCT ON(channel) channel,version,enabled,mission_type,guidance FROM channel_rules ORDER BY channel,version DESC');
export async function channelRule({tx,actor,b}){
  secure(tx);
  const channel=choice(b.channel,'channel',channels);
  await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['channel:'+channel]);
  const previous=await one(tx,'SELECT version FROM channel_rules WHERE channel=$1 ORDER BY version DESC LIMIT 1',[channel]);
  requireThat(previous.version===b.version,'채널 기준을 새로고침하세요.');
  await tx.query('INSERT INTO channel_rules VALUES($1,$2,$3,$4,$5,$6,now())',
    [channel,previous.version+1,yes(b.enabled,'enabled'),choice(b.mission,'mission',['experience','none']),text(b.guidance,'guidance',1000),actor.id]);
  await audit(tx,actor.id,null,'policy.channel',channel,'채널 검토 기준 변경',{version:previous.version+1});
  return {ok:true};
}
