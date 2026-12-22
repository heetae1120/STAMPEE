import {workerPulse} from '../server/worker-safety.mjs';
import {configured} from '../server/marketing-providers.mjs';
import {approvals,paymentReview} from '../server/activation.mjs';
import {webhookConfig} from '../server/commerce/webhook.mjs';
import {migrate} from '../server/db.mjs';
import {decisions} from '../server/decisions.mjs';
import {diagnostic} from '../server/commerce/finance.mjs';
import {config,requirements} from '../server/config.mjs';
import {postgres} from '../server/postgres.mjs';
import {chromePath} from '../server/reports/pdf.mjs';
import {existsSync} from 'node:fs';

async function diagnose(){
  let c;
  const e=process.env;
  try{c=config()}catch(error){
    // config() uses fixed messages only. Never echo input, provider errors or DSNs.
    const known=['Invalid server environment','Invalid port/pool','HTTPS same-origin required','Invalid database TLS mode','DATABASE_URL required','Invalid database URL','Database isolation required','Payment key environment mismatch'];
    console.log(JSON.stringify([{service:'Configuration',status:'BLOCKED',canActivate:false,
      error:known.includes(error.message)?error.message:'INVALID_PROVIDER',missing:['APP_BASE_URL','DATABASE_URL'].filter(k=>!e[k])}]));
    process.exitCode=1;return;
  }
  const row=(service,provider,missing=[],status=null,checkedAt=null,error=null)=>({
    service,provider,environment:c.mode,configured:!missing.length,
    status:status??(missing.length?'NOT_CONFIGURED':'CONFIGURED'),checkedAt,error,canActivate:false,missing});
  const result=Object.entries(c.selected).map(([name,p])=>row(name,p,
    p==='disabled'?[name+'_PROVIDER']:requirements[name].map(k=>name==='AUTH'&&c.mode==='test'&&k==='SUPABASE_URL'?'SUPABASE_AUTH_URL':k).filter(k=>!process.env[k]&&!['mock','outbox','local'].includes(p))));
  // Capabilities of this build and current configuration are independent of test evidence.
  const local=c.mode==='test';
  const authKeys=requirements.AUTH.map(k=>local&&k==='SUPABASE_URL'?'SUPABASE_AUTH_URL':k);
  const missingAuth=authKeys.filter(k=>!process.env[k]);
  if(c.selected.AUTH!=='supabase')missingAuth.push('AUTH_PROVIDER');
  if(!c.url)missingAuth.push('DATABASE_URL');
  if(c.selected.EMAIL!==(local?'outbox':'resend'))missingAuth.push('EMAIL_PROVIDER');
  if(!local){
    missingAuth.push(...requirements.EMAIL.filter(k=>!process.env[k]));
    if(process.env.AUTH_SEND_ENABLED!=='true')missingAuth.push('AUTH_SEND_ENABLED');
  }
  for(const [service,provider,evidence] of [['Email Auth','supabase','LOCAL_VERIFIED'],['Kakao','kakao','MOCK_VERIFIED'],
    ['Naver','naver','MOCK_VERIFIED'],['Admin MFA','totp','LOCAL_VERIFIED']]){
    const missing=[...missingAuth];
    const social=['kakao','naver'].includes(provider);
    if(social)for(const suffix of ['_CLIENT_ID','_CLIENT_SECRET']){
      const key=provider.toUpperCase()+suffix;
      if(!process.env[key])missing.push(key);
    }
    const blocked=c.hosted||social&&local;
    const status=missing.length?'NOT_CONFIGURED':blocked?'BLOCKED':'IMPLEMENTED';
    result.push({...row(service,provider,missing,status),phase09bTestEvidence:evidence});
  }
  result.push({...row('PG readiness',c.selected.PAYMENT,[],'BLOCKED'),...diagnostic()});
  result.push({...row('Payment approvals','release',[],'BLOCKED'),pending:Object.keys(paymentReview).filter(k=>!paymentReview[k])});
  for(const [service,keys,evidence] of [
    ['Domain',['APP_BASE_URL','PUBLIC_SITE_URL'],'CONFIGURATION_REQUIRED'],
    ['Hosting',['BUILD_VERSION'],'EXTERNAL_VALIDATION_REQUIRED'],
    ['Transaction mail',['EMAIL_FROM','RESEND_API_KEY','TRANSACTION_SEND_ENABLED'],'MOCK_VERIFIED'],
    ['Private evidence',['SUPABASE_URL','SUPABASE_SERVER_SECRET_KEY','EVIDENCE_STORAGE_APPROVED'],'LOCAL_VERIFIED'],
    ['Business registry',['NTS_SERVICE_KEY','NTS_LOOKUP_ENABLED'],'MOCK_VERIFIED'],
    ['GA4',['GA4_MEASUREMENT_ID'],'MOCK_VERIFIED'],['GTM',['GTM_CONTAINER_ID'],'MOCK_VERIFIED'],
    ['Meta Pixel',['META_PIXEL_ID'],'MOCK_VERIFIED'],['Meta CAPI',['META_PIXEL_ID','META_CAPI_ACCESS_TOKEN','META_GRAPH_VERSION','MEASUREMENT_POLICY'],'EXTERNAL_VALIDATION_REQUIRED'],
    ['Search ownership',['GOOGLE_SITE_VERIFICATION','NAVER_SITE_VERIFICATION'],'APPROVAL_REQUIRED']
  ]){
    const missing=keys.filter(k=>!e[k]);
    result.push({...row(service,'static',missing,missing.length?'NOT_CONFIGURED':'APPROVAL_REQUIRED'),evidence,externalVerified:false});
  }
  const invalid=[];
  const check=(key,rule)=>{if(e[key]&&!rule.test(e[key]))invalid.push(key)};
  for(const key of ['SESSION_SECRET','ENCRYPTION_KEY'])check(key,/^[0-9a-f]{64}$/i);
  if(e.SESSION_SECRET&&e.SESSION_SECRET.toLowerCase()===e.ENCRYPTION_KEY?.toLowerCase())invalid.push('INDEPENDENT_KEYS');
  check('SUPABASE_URL',/^https:\/\/[a-z0-9-]+\.supabase\.co$/);
  check('SUPABASE_AUTH_URL',/^http:\/\/127\.0\.0\.1:59999$/);
  check('EMAIL_FROM',/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  check('PAYMENT_MODE',c.mode==='production'?/^(OFF|PRODUCTION)$/:local?/^(OFF|MOCK)$/:/^(OFF|TEST)$/);
  for(const key of ['TOSS_CLIENT_KEY','TOSS_SECRET_KEY'])check(key,/^(test|live)_(ck|sk)_[0-9A-Za-z_-]+$/);
  const channels=configured(e);
  for(const [key,label] of [['GA4_MEASUREMENT_ID','GA4'],['GTM_CONTAINER_ID','GTM'],['META_PIXEL_ID','Pixel']])
    if(e[key]&&!channels[label])invalid.push(key);
  if(!['chromium','weasyprint'].includes(e.STAMPY_PDF_ENGINE||'chromium'))invalid.push('STAMPY_PDF_ENGINE');
  if(invalid.length)process.exitCode=1;
  result.push({...row('Formats','static',[],invalid.length?'BLOCKED':'VALID'),invalid},
    {...row('External approvals','code',[],'BLOCKED'),approvals},
    {...row('Marketing','offline',[],'BLOCKED'),channels},
    row('HTTPS','same-origin',[],c.hosted?'STATIC_ONLY':'LOCAL_ONLY'),
    row('Webhook','Toss',webhookConfig(e)?[]:['TOSS_MID','TOSS_WEBHOOK_SECRET'],'BLOCKED'));
  const paged=e.STAMPY_PDF_ENGINE==='weasyprint';
  const available=existsSync(paged?'/opt/pdf/bin/python':chromePath()||'');
  result.push(row('PDF',paged?'weasyprint':'chromium',available?[]:[paged?'worker-paged':'STAMPY_CHROME'],available?'BINARY_ONLY':'NOT_CONFIGURED'));
  if(c.hosted){
    for(const name of ['Database','Migrations','Worker','Decisions'])result.push(row(name,'postgres',[],'EXTERNAL_NOT_PROBED'));
  }else if(c.url){
    const db=postgres(c);
    let connected=false;
    try{
      await db.query('SELECT 1');
      connected=true;
      result.push(row('Database','postgres',[],c.hosted?'CONFIGURED':'LOCAL_VERIFIED',new Date()));
      await migrate(db,{checkOnly:true,mode:c.mode});
      const {name}=(await db.query('SELECT max(name) AS name FROM schema_migrations')).rows[0];
      result.push(row('Migrations',name,[],'LOCAL_VERIFIED'));
      const pulse=await workerPulse(db);
      result.push(row('Worker','postgres',[],pulse.state==='fresh'?'LOCAL_VERIFIED':'STALE',pulse.seen_at,
        pulse.state==='future'?'CLOCK_SKEW':pulse.state==='missing'?'NO_HEARTBEAT':null));
      const pending=(await decisions(db)).filter(d=>!['approved','planned','active'].includes(d.state));
      result.push(row('Decisions','internal',pending.map(d=>d.topic),pending.length?'PENDING':'RECORDED'));
    }catch{
      if(connected)result.push(row('Migrations','postgres',[],'BLOCKED'));
      if(!connected)result.push(row('Database','postgres',[],'BLOCKED',new Date(),'DB_UNAVAILABLE'));
      result.push(row('Worker','postgres',[],'BLOCKED',new Date(),'DB_OR_SCHEMA_UNAVAILABLE'));
      process.exitCode=1;
    }finally{await db.close()}
  }else result.push(row('Database','pglite'),row('Worker','postgres',['DATABASE_URL']));
  console.log(JSON.stringify(result,null,2));
}
diagnose().catch(()=>{console.error('INVALID_CONFIGURATION');process.exitCode=1});
