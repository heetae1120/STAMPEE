// Read-only settings check. Never connect, start a process or print environment values.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {config,requirements} from '../server/config.mjs';
import {authorized,matchesBetaProject,publicProviderApproved} from '../server/activation.mjs';
import {security} from '../server/auth/security.mjs';
import {address} from '../server/auth/accounts.mjs';
import {supportEmail} from '../server/support-contact.mjs';

// Reject the existing trial even if its database is later emptied. Runtime
// assertBetaDatabase must still check the actual target for trial identities.
const trialProject='3938394f5e0113c7f1e5d3aaa4d890213017c0323820bf78d4db20ec78b4d5d1';
export const isTrialProject=url=>createHash('sha256').update(url).digest('hex')===trialProject;
const required={
  APP_ENV:'production',APP_BASE_URL:'https://stampee.co.kr',
  DATABASE_SCHEMA:'stampy',DATABASE_SSL_MODE:'verify-full',AUTH_PROVIDER:'supabase',
  STORAGE_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',AUTH_SEND_ENABLED:'true',
  EVIDENCE_STORAGE_APPROVED:'true',PUBLIC_SIGNUP_ENABLED:'true',PUBLIC_SOCIAL_SIGNUP_ENABLED:'true',
  FREE_RECRUITMENT_ENABLED:'true',PAYMENT_MODE:'OFF',PAYMENT_ENABLED:'false',PAYMENT_PROVIDER:'disabled'
};

export function inspectPublicRelease(e={},role,imageCommit){
  const issues=[];
  const need=(ok,code)=>{if(!ok)issues.push(code)};
  for(const [key,value] of Object.entries(required))need(e[key]===value,key);
  const missing=['DATABASE_URL',...requirements.AUTH,...requirements.EMAIL,'RESEND_WEBHOOK_SECRET',
    'SUPPORT_EMAIL','STAMPY_RELEASE_SHA'].filter(k=>!e[k]?.trim());
  need(!missing.length,'MISSING_SETTINGS');
  need(!Object.keys(e).some(k=>e[k]&&/^(TOSS_|SUPABASE_AUTH_URL|STAMPY_JOURNEY|STAGING_SOCIAL_INVITE|ADMIN_INVITE_EMAIL|APPROVE_|AUTH_TEST_RECIPIENTS)/.test(k))&&
    !['PRIVATE_BETA_ENABLED','KAKAO_OWNER_SIGNUP','KAKAO_ADMIN_TEST','KAKAO_TRIAL_CAMPAIGNS',
      'PAYMENT_TEST_APPROVED','TRANSACTION_SEND_ENABLED'].some(k=>e[k]==='true'),'FREE_ONLY_ISOLATION');
  let c;
  try{c=config(e)}catch{issues.push('CONFIG')}
  need(matchesBetaProject(c)&&!!new URL(c.url).password&&
    !isTrialProject(c.target.project),'DEDICATED_DATABASE');
  need(e.SUPABASE_SERVER_SECRET_KEY!==e.SUPABASE_PUBLISHABLE_KEY,'SUPABASE_KEY_PAIR');
  try{security(c,e)}catch{issues.push('SESSION_KEYS')}
  try{need(supportEmail(e),'SUPPORT_EMAIL')}catch{issues.push('SUPPORT_EMAIL')}
  try{
    const sender=address(e.EMAIL_FROM);
    need(sender===e.EMAIL_FROM&&/@(?:[a-z0-9-]+\.)*stampee\.co\.kr$/.test(sender),'EMAIL_FROM');
  }catch{issues.push('EMAIL_FROM')}
  need(/^re_\S+$/.test(e.RESEND_API_KEY||'')&&/^whsec_\S+$/.test(e.RESEND_WEBHOOK_SECRET||''),'RESEND_CREDENTIALS');
  need(['KAKAO','NAVER'].some(k=>/^\S+$/.test(e[k+'_CLIENT_ID']||'')&&/^\S+$/.test(e[k+'_CLIENT_SECRET']||'')&&
    e[k+'_CLIENT_ID']!==e[k+'_CLIENT_SECRET']),'SOCIAL_CREDENTIALS');
  need(c?.mode==='production'&&c.publicSocial&&authorized(c,'signup')&&authorized(c,'evidence'),'PRODUCTION_REVIEW');
  need(c&&['kakao','naver'].some(name=>publicProviderApproved(c,e,name)),'SOCIAL_REVIEW');
  need(/^[a-f0-9]{40}$/.test(e.STAMPY_RELEASE_SHA||''),'STAMPY_RELEASE_SHA');
  if(role!==undefined){
    need(e.RENDER_GIT_BRANCH==='main','BRANCH');
    need(['web','worker'].includes(role)&&role===e.RENDER_SERVICE_TYPE,'SERVICE_ROLE');
    need(e.RENDER==='true'&&e.NODE_ENV==='production'&&e.IS_PULL_REQUEST!=='true','RENDER');
    need(!!imageCommit&&imageCommit===e.STAMPY_RELEASE_SHA&&imageCommit===e.RENDER_GIT_COMMIT,'IMAGE_REVISION');
    if(role==='worker')need(e.STAMPY_PDF_ENGINE==='weasyprint','PDF_ENGINE');
  }
  return {status:issues.length?'BLOCKED':'CONFIGURED_ONLY',issues,missing,runtime:'NOT_RUN'};
}

if(import.meta.main){
  try{
    const [role,...extra]=process.argv.slice(2);
    if(extra.length||role!==undefined&&!['web','worker'].includes(role))throw Error();
    const image=role?await readFile(new URL('../image-revision',import.meta.url),'utf8').catch(()=>''):undefined;
    const result=inspectPublicRelease(process.env,role,image);
    console.log(JSON.stringify(result));
    if(result.status==='BLOCKED')process.exitCode=1;
  }catch{console.error('PUBLIC_BETA_CHECK_FAILED');process.exitCode=1}
}
