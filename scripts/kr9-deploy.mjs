// Manual Render release gate for an isolated, invitation-only free beta.
// No migration, signup, mail or provider requests on configuration checks.
import {readFile} from 'node:fs/promises';
import {preflight} from './kr-beta-preflight.mjs';
import {config} from '../server/config.mjs';
import {postgres} from '../server/postgres.mjs';
import {verifyMigrationHistory} from '../server/db.mjs';
import {assertBetaDatabase} from '../server/beta-boundary.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {evidenceStorage} from '../server/storage.mjs';
import {checkIsolation} from '../server/auth/isolation.mjs';
import {assertWorkerTarget,workerPulse} from '../server/worker-safety.mjs';

const required={
  APP_ENV:'staging',DATABASE_SSL_MODE:'verify-full',DATABASE_SCHEMA:'stampy',
  PRIVATE_BETA_ENABLED:'true',FREE_RECRUITMENT_ENABLED:'true',PUBLIC_SIGNUP_ENABLED:'false',
  PAYMENT_ENABLED:'false',PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',PAYMENT_TEST_APPROVED:'false',
  AUTH_SEND_ENABLED:'true',EVIDENCE_STORAGE_APPROVED:'true',TRANSACTION_SEND_ENABLED:'false',
  KAKAO_ADMIN_TEST:'false',KAKAO_OWNER_SIGNUP:'false',KAKAO_TRIAL_CAMPAIGNS:'false',
  SEARCH_INDEXING:'disabled',BUSINESS_LOOKUP_PROVIDER:'disabled',MAP_PROVIDER:'disabled',MONITORING_PROVIDER:'disabled'
};
const releaseBranch='feature/kr-stage-9-infrastructure';
export async function inspectRelease(e,role,imageCommit){
  const result=await preflight(e);
  // This profile accepts only free recruitment. Legacy checkout diagnostics
  // would suggest adding merchant keys to a service that must reject them.
  const issues=[...result.issues,...result.orders.filter(code=>code!=='TEST_GATEWAY')];
  const need=(ok,name)=>{if(!ok)issues.push(name)};
  for(const [key,value] of Object.entries(required))need(e[key]===value,key);
  need(!e.PUBLIC_SOCIAL_SIGNUP_ENABLED||e.PUBLIC_SOCIAL_SIGNUP_ENABLED==='false','SOCIAL_ISOLATION');
  need(!Object.keys(e).some(key=>e[key]&&/^(TOSS_|KAKAO_CLIENT|NAVER_|STAMPY_JOURNEY|SUPABASE_AUTH_URL|ADMIN_INVITE_EMAIL|APPROVE_|STAGING_SOCIAL_INVITE)/.test(key)),'ISOLATED_SECRETS');
  const custom=e.APP_BASE_URL==='https://dev.stampee.co.kr';
  need(custom||/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(e.APP_BASE_URL)&&
       e.APP_BASE_URL!=='https://stampy-staging.onrender.com','BETA_ORIGIN');
  need(/^[a-f0-9]{40}$/.test(e.STAMPY_RELEASE_SHA),'STAMPY_RELEASE_SHA');
  if(role){
    need(e.RENDER==='true'&&e.NODE_ENV==='production'&&e.IS_PULL_REQUEST!=='true','RENDER');
    need(['web','worker'].includes(role)&&e.RENDER_SERVICE_TYPE===role,'SERVICE_ROLE');
    need(e.RENDER_GIT_BRANCH===(custom?'develop':releaseBranch),'BRANCH');
    need(imageCommit===e.STAMPY_RELEASE_SHA&&imageCommit===e.RENDER_GIT_COMMIT,'IMAGE_REVISION');
    if(role==='web'){
      // Render exposes its original hostname even when requests use a custom domain.
      const host=e.STAMPEE_DEV_RENDER_HOST;
      need(custom ? /^[a-z0-9-]+\.onrender\.com$/.test(host)&&host!=='stampy-staging.onrender.com'&&
        host===e.RENDER_EXTERNAL_HOSTNAME&&e.RENDER_EXTERNAL_URL==='https://'+host :
        e.RENDER_EXTERNAL_URL===e.APP_BASE_URL,'WEB_TARGET');
    }
    if(role==='worker')need(e.STAMPY_PDF_ENGINE==='weasyprint','PDF_ENGINE');
  }
  return {status:issues.length?'BLOCKED':'CONFIGURED_ONLY',issues,missing:result.missing,
    database:'NOT_RUN',worker:'NOT_RUN',auth:'NOT_RUN',storage:'NOT_RUN'};
}

// Check schema and grants before a release. Owner enrollment and the initial
// worker pulse happen after boot, so do not require them for the first start.
export async function inspectRuntime(db,c,monitor=false){
  return db.transaction(async tx=>{
    await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    await tx.exec("SET LOCAL statement_timeout='5s'");
    await assertWorkerTarget(tx,c.mode);
    await checkIsolation(tx);
    await verifyMigrationHistory(tx);
    await assertBetaDatabase(tx,c);
    if((await tx.query("SELECT 1 FROM accounts WHERE id='operator' UNION ALL SELECT 1 FROM dev_sessions LIMIT 1")).rowCount)
      throw Error('Development data in hosted database');
    return monitor?(await workerPulse(tx)).state:'NOT_RUN';
  });
}

async function main([action,...extra]){
  const command={check:null,'verify-web':'web','verify-worker':'worker',web:'web',worker:'worker',monitor:'worker'};
  if(extra.length||!Object.hasOwn(command,action))throw Error('Unsupported deployment command');
  const role=command[action];
  const revision=role?await readFile(new URL('../image-revision',import.meta.url),'utf8').catch(()=>''):undefined;
  const result=await inspectRelease(process.env,role,revision);
  // Launchers use the server's own startup checks, including worker reconnection.
  // Reserve extra checks for the pre-deploy and pulse probes.
  if(role&&action!==role&&result.status!=='BLOCKED'){
    const c=config(),db=postgres({...c,max:1});
    try{
      result.worker=await inspectRuntime(db,c,action==='monitor');
      result.database='CHECKED';
      if(action==='monitor'&&result.worker!=='fresh'){
        result.issues.push('WORKER_PULSE');
        result.status='BLOCKED';
      }else result.status='CHECKED_ONLY';
    }catch{
      result.issues.push('DATABASE_CHECK');
      result.database=result.status='BLOCKED';
    }finally{await db.close()}
    // No provider calls on check, monitor, rejected targets or rejected databases.
    if(result.status==='CHECKED_ONLY'&&action.startsWith('verify-')){
      try{
        await identityProvider(c,process.env).checkSettings();
        result.auth='CHECKED';
      }catch{
        result.issues.push('AUTH_SETTINGS');
        result.auth=result.status='BLOCKED';
      }
      try{
        await evidenceStorage(c,process.env).checkBucket();
        result.storage='CHECKED';
      }catch{
        result.issues.push('PRIVATE_BUCKET');
        result.storage=result.status='BLOCKED';
      }
    }
  }
  console.log(JSON.stringify(result));
  if(result.status==='BLOCKED'){process.exitCode=1;return}
  if(action==='web')await import('../server/hosted.mjs');
  if(action==='worker')await import('../server/worker.mjs');
}
if(import.meta.main)main(process.argv.slice(2)).catch(()=>{
  console.error('PRIVATE_RELEASE_CHECK_FAILED');
  process.exitCode=1;
});
