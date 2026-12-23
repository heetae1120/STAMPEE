// No startup, migration, delivery, login or test uploads. An explicit role and
// an approved release in the matching Render image are required for all probes.
import {readFile} from 'node:fs/promises';
import {inspectPublicRelease} from './kr12-readiness.mjs';
import {inspectRuntime} from './kr9-deploy.mjs';
import {config} from '../server/config.mjs';
import {postgres} from '../server/postgres.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {evidenceStorage} from '../server/storage.mjs';
import {assertBetaRuntime} from '../server/beta-boundary.mjs';
import {reviewedVersions} from '../server/activation.mjs';
import {launchStatus} from '../server/launch.mjs';
import {authMailHealth} from '../server/beta-readiness.mjs';
import {reviewedPublication} from '../server/compliance/policies.mjs';
import {requirementsFor} from '../server/compliance/decisions.mjs';

const policies=['service','privacy','marketing','brand','campaign','verification','sharing','processing'];
// Only the effective publication and the specific decision revisions it used
// count. A later proposal must neither invalidate nor authorize an earlier text.
export async function pendingPolicies(tx,versions){
  const {rows}=await tx.query(`WITH active AS (
      SELECT DISTINCT ON(policy) policy,version,audience,body ~ '[^[:space:]]' AS has_body FROM policy_versions
      WHERE policy=ANY($1::text[]) AND status='published'
        AND (effective_on<=(now() AT TIME ZONE 'Asia/Seoul')::date OR created_by IS NULL)
      ORDER BY policy,published_at DESC
    )
    SELECT a.policy,a.version,a.audience,a.has_body,d.topic FROM active a
      JOIN policy_actions p USING(policy,version)
      JOIN operating_decisions d ON p.decisions->d.topic=to_jsonb(d.revision)
    WHERE p.action='publish' AND d.state='approved' AND d.author<>d.actor_id`,[policies]);
  const pending=[];
  for(const name of policies){
    const evidence=rows.filter(r=>r.policy===name),version=evidence[0]?.version;
    const audience=['brand','verification'].includes(name)?'business':'all';
    if(!version||/^(test|dev|draft)/i.test(version)||evidence[0].audience!==audience||!evidence[0].has_body||
       (['privacy','service','marketing'].includes(name)&&version!==versions?.[name])||
       !requirementsFor(name).every(topic=>evidence.some(r=>r.topic===topic&&r.version===version))||
       !await reviewedPublication(tx,name,version))pending.push(name);
  }
  return pending;
}

export function operationalIssues(status,mail){
  const issues=[];
  if(!status.binding||!status.ownerMfa)issues.push('DB_OR_OWNER');
  if(!status.approvals.signup||status.approvals.payment||status.approvals.transactions)issues.push('FREE_RELEASE');
  if(!['privacy','service','marketing'].every(k=>status.policies.some(p=>p.policy===k&&p.ready)))issues.push('SIGNUP_POLICIES');
  if(status.worker!=='fresh')issues.push('WORKER_PULSE');
  if([status.failed,status.overdue,status.mailIssues,mail.issues,mail.local].some(n=>n!==0))issues.push('WORKER_OR_MAIL');
  if(!status.controlsValid)issues.push('CONTROLS');
  return issues;
}

export async function inspectPublicData(db,c,full){
  return db.transaction(async tx=>{
    // Use the KR9 read-only, repeatable-read transaction for all observations.
    // It checks the environment binding, grants, every migration checksum,
    // trial/private records and development fixtures before any other query.
    await inspectRuntime({transaction:run=>run(tx)},c);
    if(!full)return {issues:[]};
    const snapshot={...tx,mode:c.mode,runtime:c};
    const status=await launchStatus(snapshot,null);
    const issues=operationalIssues(status,await authMailHealth(snapshot));
    const pending=await pendingPolicies(snapshot,reviewedVersions(c));
    if(pending.length)issues.push('POLICY_EVIDENCE');
    // A pre-opening check can succeed while intake is still paused.
    const paused=Object.fromEntries(['maintenance','signup','recruitment'].map(k=>
      [k,status.switches.find(s=>s.key==='pause.'+k&&s.valid)?.applied??null]));
    return {issues,pending,paused,worker:status.worker};
  });
}

export async function providerIssues(createAuth,createStorage){
  let failure='AUTH_SETTINGS';
  try{
    const auth=createAuth();
    await auth.checkSettings();
    // Public settings use the publishable key. Signup also needs server-side Auth access.
    failure='AUTH_ADMIN_ACCESS';
    await auth.checkAdminAccess();
    failure='PRIVATE_BUCKET';
    await createStorage().checkBucket();
    return [];
  }catch{return [failure]}
}

export async function checkPublicRuntime(action='check',env=process.env){
  const role=/^(verify|full)-(web|worker)$/.exec(action)?.[2];
  if(!role&&action!=='check')throw Error('Invalid public check');
  const image=role?await readFile(new URL('../image-revision',import.meta.url),'utf8').catch(()=>''):undefined;
  const result=inspectPublicRelease(env,role,image);
  if(!role||result.status!=='CONFIGURED_ONLY')return result;
  const full=action.startsWith('full-');
  try{
    const c=config(env);
    assertBetaRuntime(c);
    const db=postgres({...c,max:1});
    try{Object.assign(result,await inspectPublicData(db,c,full))}
    finally{await db.close()}
    if(!result.issues.length){
      result.issues=await providerIssues(()=>identityProvider(c,env),()=>evidenceStorage(c,env));
    }
  }catch{result.issues.push('DATABASE_CHECK')}
  const blocked=result.issues.length>0;
  result.status=blocked?'BLOCKED':'CHECKED_ONLY';
  result.runtime=blocked?'BLOCKED':full?'FULL':'VERIFIED';
  return result;
}

if(import.meta.main){
  try{
    if(process.argv.length>3)throw Error();
    const result=await checkPublicRuntime(process.argv[2]);
    console.log(JSON.stringify(result));
    if(result.status==='BLOCKED')process.exitCode=1;
  }catch{console.error('PUBLIC_RUNTIME_CHECK_FAILED');process.exitCode=1}
}
