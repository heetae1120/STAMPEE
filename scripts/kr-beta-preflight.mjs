// No outbound requests by default. Explicit probes use only the reviewed
// target. Never send mail, accept credentials on the CLI or call a merchant.
import {verifyMigrationHistory} from '../server/db.mjs';
import {assertBetaDatabase} from '../server/beta-boundary.mjs';
import {config,requirements,isolatedInvitation} from '../server/config.mjs';
import {matchesBetaProject,privateBetaApproved,authorized,permittedRecipient} from '../server/activation.mjs';
import {address} from '../server/auth/accounts.mjs';
import {checkIsolation} from '../server/auth/isolation.mjs';
import {security} from '../server/auth/security.mjs';
import {paymentGateway,trading} from '../server/commerce/gateway.mjs';
import {postgres} from '../server/postgres.mjs';
import {invitationIssues} from '../server/beta-readiness.mjs';
import {recruitmentPolicies} from '../server/compliance/policies.mjs';
import {launchStatus} from '../server/launch.mjs';

function recipients(c,e){
  try{
    const owner=address(e.RESEND_ACCOUNT_EMAIL);
    const list=new Set(e.AUTH_TEST_RECIPIENTS.split(',').map(v=>address(v.trim())));
    // At least one independent participant besides the operator.
    return owner===e.RESEND_ACCOUNT_EMAIL&&list.has(owner)&&list.size>1&&list.size===e.AUTH_TEST_RECIPIENTS.split(',').length&&
      [...list].every(email=>!/[.](test|invalid|example|localhost)$/i.test(email)&&(!c||permittedRecipient(c,e,email)));
  }catch{return false}
}

export function observations(status,free=false){
  const {binding,ownerMfa,worker,policies,controlsValid,switches,failed,overdue,mailIssues}=status;
  const running=key=>controlsValid&&switches.some(s=>s.key==='pause.'+key&&s.applied===false);
  return {
    binding,ownerMfa,worker,policyCount:policies.filter(p=>p.ready).length,
    policiesReady:['privacy','service','marketing'].every(key=>policies.some(p=>p.policy===key&&p.ready)),
    enrollmentOpen:running('maintenance')&&running('signup'),
    recruitmentOpen:(free?['maintenance','recruitment']:['maintenance','recruitment','orders','payment']).every(running),
    failed,overdue,mailIssues,activeInvites:status.grants,issues:invitationIssues(status),
    authMail:status.authMail&&{accepted:status.authMail.accepted,delivered:status.authMail.delivered,
      issues:status.authMail.issues,local:status.authMail.local}
  };
}

export async function inspectDatabase(db,c){
  return db.transaction(async tx=>{
    await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    await tx.exec("SET LOCAL statement_timeout='5s'");
    await checkIsolation(tx);
    await verifyMigrationHistory(tx);
    await assertBetaDatabase(tx,c);
    const result=observations(await launchStatus({...tx,runtime:c},null),c.freeRecruitment);
    if(c.freeRecruitment)result.recruitmentPoliciesReady=!!await recruitmentPolicies(tx,true);
    return result;
  });
}

// The transport receives a fixed relative path, never an arbitrary URL or
// credentials. Do not echo response bodies, headers, user data or redirects.
export async function checkGuestPages(read,free=false){
  const checks=[
    ['HEALTH','/api/v1/health',async r=>{
      const {data}=await r.json();
      return data?.mode==='staging'&&data.status==='ok'&&data.database===1;
    }],
    ['PRIVATE_SHELL','/signup',async r=>{
      const html=await r.text();
      return ['stampy-managed','stampy-auth','stampy-private-beta'].every(name=>html.includes('name="'+name+'"'))
        &&html.includes('name="stampy-free-recruitment"')===free
        &&!html.includes('name="stampy-journey"')&&r.headers.get('content-security-policy')?.includes("frame-ancestors 'none'");
    }],
    ['INVITE_ONLY','/api/v1/auth/status',async r=>{
      const {data}=await r.json();
      return data?.privateBeta===true&&!!data.freeRecruitment===free&&data.sandbox===false&&data.user===null&&data.signupEnabled===true&&
        data.socialSignupEnabled===false&&Array.isArray(data.providers)&&!data.providers.length;
    }],
    ['PRIVATE_CATALOG','/api/v1/campaigns',async r=>{
      const {data}=await r.json();
      return Array.isArray(data)&&data.length===0;
    }],
    ['ROBOTS','/robots.txt',async r=>(await r.text()).trim()==='User-agent: *\nDisallow: /'],
    ['SITEMAP','/sitemap.xml',async r=>/^<\?xml[^>]*>\s*<urlset[^>]*>\s*<\/urlset>\s*$/.test(await r.text())]
  ];
  const issues=[];
  for(const [code,path,valid] of checks){
    try{
      const response=await read(path);
      const header=k=>response.headers.get(k)||'';
      if(response.status!==200||response.redirected||!header('cache-control').includes('no-store')||
        !header('x-robots-tag').includes('noindex')||header('referrer-policy')!=='no-referrer'||
        !/^max-age=[1-9]/.test(header('strict-transport-security'))||!await valid(response))issues.push(code);
    }catch{issues.push(code)}
  }
  return issues;
}

export async function preflight(e,{database=false,https=false}={}){
  const issues=[],orders=[];
  const need=(ok,code)=>{if(!ok)issues.push(code)};
  let c;
  try{c=config(e)}catch{issues.push('CONFIG')}
  need(c?.hosted&&c.mode==='staging'&&c.privateBeta&&c.schema==='stampy'&&c.ssl==='verify-full','PRIVATE_STAGING');
  need(isolatedInvitation(e),'ISOLATION');
  const target=matchesBetaProject(c);
  need(target,'DATABASE_TARGET');
  const keys=['APP_BASE_URL','DATABASE_URL',...requirements.AUTH,...requirements.EMAIL,'RESEND_WEBHOOK_SECRET','AUTH_TEST_RECIPIENTS','RESEND_ACCOUNT_EMAIL'];
  const missing=keys.filter(k=>!e[k]?.trim());
  need(!missing.length&&e.SUPABASE_SERVER_SECRET_KEY!==e.SUPABASE_PUBLISHABLE_KEY,'CREDENTIALS');
  try{security(c,e)}catch{issues.push('SESSION_KEYS')}
  need(e.EMAIL_FROM?.trim().toLowerCase()!=='onboarding@resend.dev'&&/^[^@\s,]+@[^@\s,]+\.[a-z]{2,}$/i.test(e.EMAIL_FROM||'')&&
    /^re_\S+$/.test(e.RESEND_API_KEY||'')&&/^whsec_\S+$/.test(e.RESEND_WEBHOOK_SECRET||'')&&e.AUTH_SEND_ENABLED==='true','SENDER');
  const reviewed=!!c&&privateBetaApproved(c)&&authorized(c,'signup');
  need(reviewed,'INVITATION_RELEASE');
  if(!reviewed)need(recipients(null,e),'RECIPIENT_FORMAT');
  else need(recipients(c,e),'APPROVED_RECIPIENTS');
  if(!reviewed||!authorized(c,'evidence')||e.EVIDENCE_STORAGE_APPROVED!=='true')orders.push('EVIDENCE_STORAGE');
  // Constructing the gateway sends no request. Use the same capability as buyer().
  if(c&&!c.freeRecruitment&&(!reviewed||!trading('staging',paymentGateway({native:true},c,e))))orders.push('TEST_GATEWAY');
  let signals=null;
  if(database&&reviewed&&target&&!issues.length){
    let db;
    try{
      db=postgres({...c,max:1});
      signals=await inspectDatabase(db,c);
      issues.push(...signals.issues);
      if(signals.recruitmentPoliciesReady===false)orders.push('RECRUITMENT_POLICIES');
      if(!signals.recruitmentOpen)orders.push('RECRUITMENT_PAUSED');
    }catch{issues.push('DB_CHECK')}
    finally{await db?.close()}
  }
  let guestPages='NOT_RUN';
  if(https&&reviewed&&target&&!issues.length){
    const failures=await checkGuestPages(path=>fetch(c.origin+path,{
      method:'GET',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)
    }),c.freeRecruitment);
    guestPages=failures.length?'BLOCKED':'CHECKED_ONLY';
    issues.push(...failures.map(code=>'HTTPS_'+code));
  }
  const checked=signals||guestPages==='CHECKED_ONLY'?'CHECKED_ONLY':'CONFIGURED_ONLY';
  return {enrollment:issues.length?'BLOCKED':checked,freeRecruitment:issues.length||orders.length?'BLOCKED':checked,
    issues,orders,missing,guestPages,database:signals??'NOT_RUN',delivery:'NOT_RUN',storageAccess:'NOT_RUN',checkout:'NOT_RUN'};
}

if(import.meta.main){
  try{
    const args=process.argv.slice(2);
    if(args.some(arg=>!['--database','--enrollment','--https'].includes(arg)))throw Error('Invalid check');
    const result=await preflight(process.env,{database:args.includes('--database'),https:args.includes('--https')});
    console.log(JSON.stringify(result));
    if((args.includes('--enrollment')?result.enrollment:result.freeRecruitment)==='BLOCKED')process.exitCode=1;
  }catch{console.error('BETA_CHECK_FAILED');process.exitCode=1}
}
