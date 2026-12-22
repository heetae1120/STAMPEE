// Never output addresses, target identifiers, tokens, DSNs or provider errors.
import {config,requirements} from '../server/config.mjs';
import {postgres} from '../server/postgres.mjs';
import {migrate} from '../server/db.mjs';
import {checkIsolation} from '../server/auth/isolation.mjs';
import {approvedPolicies,signupReady} from '../server/auth/index.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {security} from '../server/auth/security.mjs';
import {authorized,reviewedVersions} from '../server/activation.mjs';
import {paused} from '../server/measurement.mjs';

const e=process.env;
const report={database:'NOT RUN',provider:'NOT RUN',delivery:'NOT RUN',enrollment:'BLOCKED'};
let db;
try{
  const c=config();
  const local=!c.hosted&&c.mode==='test';
  if(!local&&!c.hosted)throw Error();
  report.environment=c.mode;
  report.missing=['DATABASE_URL',...requirements.AUTH.map(k=>local&&k==='SUPABASE_URL'?'SUPABASE_AUTH_URL':k),
    ...(local?[]:[...requirements.EMAIL,'RESEND_WEBHOOK_SECRET'])].filter(k=>!e[k]);
  report.approvals=Object.fromEntries(['identity','email','signup'].map(k=>[k,authorized(c,k)]));
  if(report.missing.length||e.PAYMENT_ENABLED==='true'||c.selected.AUTH!=='supabase')throw Error();
  security(c,e);
  if(c.hosted){
    if(!report.approvals.identity||!report.approvals.email||e.AUTH_CHECK_TARGET!==c.mode||
       c.schema!=='stampy'||!e.RESEND_WEBHOOK_SECRET.startsWith('whsec_'))throw Error();
  }
  const provider=identityProvider(c,e);
  db=postgres(c);
  await migrate(db,{mode:c.mode,checkOnly:true});
  if(!local)await db.transaction(checkIsolation);
  report.database='CHECKED';
  await provider.checkSettings();
  report.provider='DIRECT_SIGNUP_DISABLED';
  await db.transaction(async tx=>{
    report.policies=await approvedPolicies(tx,reviewedVersions(c),c.mode==='production');
    report.paused=await paused(tx,'signup');
    if(!report.paused&&await signupReady(tx,c,e))report.enrollment=local?'LOCAL ONLY':'GATES SATISFIED';
  });
  report.state=local?'LOCAL ONLY':'READ ONLY';
}catch{
  report.state='BLOCKED';
  process.exitCode=1;
}finally{
  await db?.close();
  console.log(JSON.stringify(report));
}
