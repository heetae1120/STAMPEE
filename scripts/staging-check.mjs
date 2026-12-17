// Offline setup assistant. URLs are derived only from a public Render origin.
// Does not print tokens, email addresses, project refs, or make network calls.
import {config,requirements} from '../server/config.mjs';
import {callbacks} from '../server/providers.mjs';
import {authorized,stagingPaymentApproved,stagingSocialApproved} from '../server/activation.mjs';
import {webhookConfig} from '../server/commerce/webhook.mjs';

export function routes(origin){
  if(typeof origin!=='string'||!/^https:\/\/[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.onrender\.com$/.test(origin))
    throw Error('Render 기본 HTTPS 주소만 입력하세요. 경로와 쿼리는 제외합니다.');
  return {app:origin,...Object.fromEntries(Object.entries(callbacks).map(([name,path])=>[name,origin+path])),
    resend:origin+'/api/v1/mail/resend'};
}
export function readiness(env){
  const issues=[];
  const need=(condition,name)=>{if(!condition)issues.push(name)};
  need(env.APP_ENV==='staging','APP_ENV=staging');
  try{routes(env.APP_BASE_URL)}catch{issues.push('APP_BASE_URL')}
  const missing=['DATABASE_URL',...requirements.AUTH,...requirements.EMAIL,'RESEND_WEBHOOK_SECRET',
    'AUTH_TEST_RECIPIENTS','RESEND_ACCOUNT_EMAIL','STAGING_SOCIAL_INVITE',
    'KAKAO_CLIENT_ID','KAKAO_CLIENT_SECRET','NAVER_CLIENT_ID','NAVER_CLIENT_SECRET',
    ...requirements.PAYMENT,'TOSS_MID','TOSS_WEBHOOK_SECRET','TOSS_WEBHOOK_KEY_ENCODING'].filter(k=>!env[k]?.trim());
  const c=(()=>{try{return config(env)}catch{return null}})();
  need(c?.schema==='stampy'&&c.ssl==='verify-full','DATABASE_SCHEMA / DATABASE_SSL_MODE / 환경 분리');
  need(c?.selected.AUTH==='supabase'&&c.selected.STORAGE==='supabase'&&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.SUPABASE_URL||''),'Supabase Auth / Storage');
  const keys=[env.SESSION_SECRET,env.ENCRYPTION_KEY,env.STAGING_SOCIAL_INVITE];
  need(keys.every(k=>/^[a-f0-9]{64}$/.test(k||''))&&new Set(keys).size===keys.length,'세션·암호화·참여 코드 분리');
  need(c?.selected.EMAIL==='resend'&&env.EMAIL_FROM==='onboarding@resend.dev'&&
    /^[^@\s,]+@[^@\s,]+\.[a-z]{2,}$/.test(env.RESEND_ACCOUNT_EMAIL||'')&&
    env.AUTH_TEST_RECIPIENTS===env.RESEND_ACCOUNT_EMAIL&&env.RESEND_WEBHOOK_SECRET?.startsWith('whsec_'),
    'Resend 본인 계정 1개 / 발신 주소 / 웹훅');
  need(env.TRANSACTION_SEND_ENABLED!=='true'&&env.SEARCH_INDEXING!=='enabled','거래 메일 및 검색 비활성');
  need(c?.selected.PAYMENT==='toss'&&env.PAYMENT_MODE==='TEST'&&/^test_ck_[\w-]+$/.test(env.TOSS_CLIENT_KEY||'')&&
    /^test_sk_[\w-]+$/.test(env.TOSS_SECRET_KEY||'')&&webhookConfig(env,true),'Toss 개별 연동 TEST 키 / 보안 키 / 서명 형식');
  const approvals={};
  for(const name of ['identity','email','signup','evidence'])approvals[name]=!!c&&authorized(c,name);
  for(const name of ['kakao','naver'])approvals[name]=!!c&&stagingSocialApproved(c,env,name);
  approvals.toss=!!c&&stagingPaymentApproved(c,env);
  const locked=Object.keys(approvals).filter(k=>!approvals[k]);
  const off=['AUTH_SEND_ENABLED','PUBLIC_SIGNUP_ENABLED','EVIDENCE_STORAGE_APPROVED','PAYMENT_TEST_APPROVED','PAYMENT_ENABLED']
    .filter(k=>env[k]!=='true');
  return {result:missing.length||issues.length||locked.length||off.length?'BLOCKED':'CONFIGURED_ONLY',
    missing,issues,locked,off,externalTests:'NOT RUN'};
}
if(import.meta.main){
  if(process.argv.length>2){
    try{console.log(JSON.stringify(routes(process.argv[2]),null,2))}
    catch{console.error('Render 기본 HTTPS 주소를 확인하세요. 키를 입력하지 마세요.');process.exitCode=2}
  }else{
    const check=readiness(process.env);
    console.log(JSON.stringify(check,null,2));
    if(check.result==='BLOCKED')process.exitCode=1;
  }
}
