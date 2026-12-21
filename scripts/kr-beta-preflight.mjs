// Never authorize a release, send mail or contact a merchant. The optional DB
// pass only runs against a reviewed invitation target, using the runtime role.
import {verifyMigrationHistory} from '../server/db.mjs';
import {assertBetaDatabase} from '../server/beta-boundary.mjs';
import {config,requirements,isolatedInvitation} from '../server/config.mjs';
import {matchesBetaProject,privateBetaApproved,authorized,permittedRecipient} from '../server/activation.mjs';
import {address} from '../server/auth/accounts.mjs';
import {checkIsolation} from '../server/auth/isolation.mjs';
import {security} from '../server/auth/security.mjs';
import {paymentGateway,trading} from '../server/commerce/gateway.mjs';
import {postgres} from '../server/postgres.mjs';
import {launchStatus} from '../server/launch.mjs';

function recipients(c,e){
  try{
    const owner=address(e.RESEND_ACCOUNT_EMAIL);
    const list=new Set(e.AUTH_TEST_RECIPIENTS.split(',').map(v=>address(v.trim())));
    // At least one independent participant besides the operator.
    return owner===e.RESEND_ACCOUNT_EMAIL&&list.has(owner)&&list.size>1&&
      [...list].every(email=>permittedRecipient(c,e,email));
  }catch{return false}
}

export function observations(status){
  const {binding,ownerMfa,worker,policies,controlsValid,switches,failed,overdue,mailIssues}=status;
  const running=key=>controlsValid&&switches.some(s=>s.key==='pause.'+key&&s.applied===false);
  return {
    binding,ownerMfa,worker,policyCount:policies.filter(p=>p.ready).length,
    policiesReady:['privacy','service','marketing'].every(key=>policies.some(p=>p.policy===key&&p.ready)),
    enrollmentOpen:running('maintenance')&&running('signup'),
    recruitmentOpen:['maintenance','recruitment','orders','payment'].every(running),
    failed,overdue,mailIssues,activeInvites:status.grants
  };
}

export async function inspectDatabase(db,c){
  return db.transaction(async tx=>{
    await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    await tx.exec("SET LOCAL statement_timeout='5s'");
    await checkIsolation(tx);
    await verifyMigrationHistory(tx);
    await assertBetaDatabase(tx,c);
    return observations(await launchStatus({...tx,runtime:c},null));
  });
}

export async function preflight(e,{database=false}={}){
  const issues=[],orders=[];
  const need=(ok,code)=>{if(!ok)issues.push(code)};
  let c;
  try{c=config(e)}catch{issues.push('CONFIG')}
  need(c?.hosted&&c.mode==='staging'&&c.privateBeta&&c.schema==='stampy'&&c.ssl==='verify-full','PRIVATE_STAGING');
  need(isolatedInvitation(e),'ISOLATION');
  const target=matchesBetaProject(c);
  need(target,'DATABASE_TARGET');
  const keys=[...requirements.AUTH,...requirements.EMAIL,'RESEND_WEBHOOK_SECRET','AUTH_TEST_RECIPIENTS','RESEND_ACCOUNT_EMAIL'];
  const missing=keys.filter(k=>!e[k]?.trim());
  need(!missing.length&&e.SUPABASE_SERVER_SECRET_KEY!==e.SUPABASE_PUBLISHABLE_KEY,'CREDENTIALS');
  try{security(c,e)}catch{issues.push('SESSION_KEYS')}
  need(e.EMAIL_FROM?.trim().toLowerCase()!=='onboarding@resend.dev'&&/^[^@\s,]+@[^@\s,]+\.[a-z]{2,}$/i.test(e.EMAIL_FROM||'')&&
    /^re_\S+$/.test(e.RESEND_API_KEY||'')&&/^whsec_\S+$/.test(e.RESEND_WEBHOOK_SECRET||'')&&e.AUTH_SEND_ENABLED==='true','SENDER');
  const reviewed=!!c&&privateBetaApproved(c)&&authorized(c,'signup');
  need(reviewed,'INVITATION_RELEASE');
  if(reviewed)need(recipients(c,e),'APPROVED_RECIPIENTS');
  if(!reviewed||!authorized(c,'evidence')||e.EVIDENCE_STORAGE_APPROVED!=='true')orders.push('EVIDENCE_STORAGE');
  // Constructing the gateway sends no request. Use the same capability as buyer().
  if(!reviewed||!trading('staging',paymentGateway({native:true},c,e)))orders.push('TEST_GATEWAY');
  let signals=null;
  if(database&&reviewed&&target&&!issues.length){
    let db;
    try{
      db=postgres({...c,max:1});
      signals=await inspectDatabase(db,c);
      need(signals.binding&&signals.ownerMfa,'DB_OR_OWNER');
      need(signals.policiesReady,'POLICIES');
      need(signals.enrollmentOpen,'INTAKE');
      need(signals.worker==='fresh'&&[signals.failed,signals.overdue,signals.mailIssues].every(n=>n===0),'WORKER_OR_MAIL');
      if(!signals.recruitmentOpen)orders.push('RECRUITMENT_PAUSED');
    }catch{issues.push('DB_CHECK')}
    finally{await db?.close()}
  }
  const checked=signals?'CHECKED_ONLY':'CONFIGURED_ONLY';
  return {enrollment:issues.length?'BLOCKED':checked,freeRecruitment:issues.length||orders.length?'BLOCKED':checked,
    issues,orders,missing,database:signals??'NOT_RUN',delivery:'NOT_RUN',storageAccess:'NOT_RUN',checkout:'NOT_RUN'};
}

if(import.meta.main){
  try{
    const result=await preflight(process.env,{database:process.argv.includes('--database')});
    console.log(JSON.stringify(result));
    if(result.freeRecruitment==='BLOCKED')process.exitCode=1;
  }catch{console.error('BETA_CHECK_FAILED');process.exitCode=1}
}
