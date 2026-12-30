import {createHash} from 'node:crypto';
// Only reviewed releases can enable a capability in a particular environment.
// A key, a database setting or a client flag never constitutes approval.
export const approvals=Object.freeze({
  identity:false,signup:false,email:false,transactions:false,publicImages:false,evidence:false,social:false,registry:false,
  payment:false,indexing:false,tracking:false,monitoring:false
});

// Populate only in a separately approved release. References are non-secret
// review records, never environment switches or user-provided request data.
const releases=Object.freeze({staging:null,production:null});
// A future invitation release must not replace the pinned owner-only staging review.
const invitationRelease=null;
const stageReview=c=>c.privateBeta?invitationRelease:releases.staging;
// The private staging review covers identity and the owner's single Resend inbox.
// Pin the four exact settings together, without publishing project identifiers.
// See the STAMPY migration records and docs/STAGING_IDENTITY.md.
const stagingPin='92346a12eeb9532abde933f63f3f0ba6b5ad3eb534caaa75a1bddd93890c8b9d';
function identityRelease(c){
  if(c.privateBeta)return stageReview(c);
  if(releases[c.mode]||c.mode!=='staging'||!c.hosted||!c.target||c.ssl!=='verify-full'||
     c.schema!=='stampy'||c.selected?.AUTH!=='supabase'||c.selected?.EMAIL!=='resend'||
     c.selected?.PAYMENT!=='disabled'||c.origin!==c.target.origin)return releases[c.mode];
  const {origin,project,database,sender}=c.target;
  if(![origin,project,database,sender].every(v=>typeof v==='string'&&v.length>0)||
     createHash('sha256').update(JSON.stringify([origin,project,database,sender])).digest('hex')!==stagingPin)return null;
  const db=new URL(c.url);
  if(db.username!=='stampy_runtime.'+new URL(project).hostname.split('.')[0]||
     db.host+db.pathname+'/stampy'!==database||db.search||db.hash)return null;
  return {mode:'staging',origin,project,database,sender,
    identity:'stampy_staging_identity_login',isolation:'stampy_staging_identity_cutover',
    directSignupBlocked:'stampy_staging_identity_login',domain:'stampy_staging_identity_cutover',
    email:'STAMPY-owner-invite-20261218'};
}
const evidence=ref=>typeof ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9._/-]{3,99}$/.test(ref);
// A shared pooler's host and database name do not identify a Supabase project.
// Check the configured database role against the reviewed Auth project as well.
export function matchesBetaProject(c){
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c?.target?.project??'')||!URL.canParse(c.url))return false;
  const project=new URL(c.target.project).hostname.split('.')[0];
  const db=new URL(c.url);
  return ['postgres:','postgresql:'].includes(db.protocol)&&!db.search&&!db.hash&&
    db.pathname==='/postgres'&&db.host+db.pathname+'/stampy'===c.target.database&&
    ((db.hostname==='db.'+project+'.supabase.co'&&db.username==='stampy_runtime')||
    (/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(db.hostname)&&db.username==='stampy_runtime.'+project));
}
export function reviewedAuth(c,capability,review){
  if(!c.hosted||!['staging','production'].includes(c.mode)||!review||review.mode!==c.mode||
    !c.target||!['origin','project','database','sender'].every(k=>c.target[k]&&review[k]===c.target[k])||
    !['isolation','directSignupBlocked','domain','identity','email'].every(k=>evidence(review[k])))return false;
  // An invite-only review must never enable the ordinary public path, or vice versa.
  if(c.privateBeta||review.privateBeta!==undefined){
    if(!c.privateBeta||c.mode!=='staging'||!matchesBetaProject(c)||c.target.sender==='onboarding@resend.dev'||
       !/^[^@\s,]+@[^@\s,]+\.[a-z]{2,}$/i.test(c.target.sender)||
       !['privateBeta','verifiedSender','isolatedBeta','storage'].every(k=>evidence(review[k])))return false;
  }
  if(capability==='identity'||capability==='email')return true;
  return capability==='signup'&&evidence(review.signup)&&evidence(review.mailReceipt)&&evidence(review.legal)
    &&(c.mode==='staging'||evidence(review.publicMail))
    &&review.signup!==review.identity&&review.signup!==review.email
    &&['privacy','service','marketing'].every(k=>/^[\w-]{1,40}$/.test(review.versions?.[k]??''));
}
export function authorized(c,capability){
  if(['identity','signup','email'].includes(capability))return reviewedAuth(c,capability,identityRelease(c));
  if(c.mode==='production'&&c.publicSocial&&capability==='evidence')
    return authorized(c,'signup')&&evidence(releases.production.storage);
  if(c.mode==='staging'&&['social','evidence'].includes(capability)){
    const review=stageReview(c);
    return reviewedStage(c,review)&&(capability==='evidence'
      ?evidence(review.storage):!c.privateBeta&&!!review.social);
  }
  return c.hosted && Object.hasOwn(approvals,capability) && approvals[capability]===c.mode;
}
export function reviewedVersions(c){
  return authorized(c,'signup')?identityRelease(c).versions:null;
}
// Pre-publication tests and all staging mail must be explicitly addressed.
export function trialRecipient(c,e,address){
  return c.hosted&&c.mode==='staging'&&e.EMAIL_FROM==='onboarding@resend.dev'&&
    e.AUTH_TEST_RECIPIENTS===address&&e.RESEND_ACCOUNT_EMAIL===address&&
    typeof address==='string'&&/^[^@\s,]+@[^@\s,]+\.[a-z]{2,}$/.test(address);
}
export function permittedRecipient(c,e,address){
  if(!c.hosted)return c.mode==='test';
  if(!authorized(c,'email')||!address||/\.(?:test|invalid|example|localhost)$/i.test(address))return false;
  if(e.EMAIL_FROM==='onboarding@resend.dev'){
    return trialRecipient(c,e,address);
  }
  if(c.mode==='production'&&authorized(c,'signup')&&
      evidence(releases.production.publicMail))return true;
  return (e.AUTH_TEST_RECIPIENTS||'').split(',').some(v=>v.trim().toLowerCase()===address);
}

// A future reviewed release must replace each hold with an evidence reference.
// These are not runtime settings. NULL is a hard stop for every merchant.
export const paymentReview=Object.freeze({
  owner:null,contract:null,officialDocumentation:null,domain:null,testMerchant:null,
  serverAndDatabase:null,authAndStorage:null,pricing:null,refundTerms:null,
  operatorsAndMfa:null,settlement:null,independentReview:null,deployment:null
});
export function paymentApproved(c){
  return c.mode==='production'&&authorized(c,'payment')&&authorized(c,'identity')&&authorized(c,'evidence')
    &&paymentReview.domain===c.origin&&Object.values(paymentReview).every(v=>typeof v==='string'&&v.trim().length>0);
}
export function stagingPaymentApproved(c,e){
  return reviewedStagePayment(c,e,stageReview(c));
}
// A separate production release pins each provider and the exact callback.
export function reviewedPublicProvider(c,e,name,review){
  if(!c.publicSocial||c.privateBeta||c.mode!=='production'||!['kakao','naver'].includes(name)||
    c.origin!==c.target?.origin||c.origin==='https://stampy-staging.onrender.com'||
    c.schema!=='stampy'||c.ssl!=='verify-full'||!matchesBetaProject(c)||
    !reviewedAuth(c,'signup',review)||!evidence(review.storage)||!evidence(review.publicSocial))return false;
  const app=review.social?.[name],prefix=name.toUpperCase();
  return !!app&&evidence(app.callback)&&evidence(app.privacy)&&evidence(app.approval)&&
    app.redirect===c.origin+'/api/v1/auth/callback/'+name&&
    typeof app.clientId==='string'&&/^\S+$/.test(app.clientId)&&app.clientId===e[prefix+'_CLIENT_ID']&&
    /^\S+$/.test(e[prefix+'_CLIENT_SECRET']||'')&&e[prefix+'_CLIENT_SECRET']!==app.clientId&&
    (name!=='naver'||app.pkce===(e.NAVER_PKCE==='true'));
}
export function publicProviderApproved(c,e,name){
  return reviewedPublicProvider(c,e,name,releases.production);
}
export function stagingSocialApproved(c,e,name){
  return reviewedSocial(c,e,name,releases.staging);
}
// Staging reviews bind a single server, project and merchant. Credentials and
// switches alone can never enable sign-in, evidence uploads or payment calls.
function reviewedStage(c,review){
  return c.mode==='staging'&&reviewedAuth(c,'signup',review)&&c.origin===c.target.origin&&
    c.ssl==='verify-full'&&c.schema==='stampy'&&c.selected?.AUTH==='supabase'&&
    c.selected.EMAIL==='resend'&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.target.project)&&
    (/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(c.origin)||(c.privateBeta===true&&c.origin==='https://dev.stampee.co.kr'))&&
    (c.privateBeta===true||c.target.sender==='onboarding@resend.dev');
}
export function privateBetaApproved(c){
  return c.privateBeta===true&&c.selected?.STORAGE==='supabase'&&reviewedStage(c,stageReview(c));
}
export function reviewedSocial(c,e,name,review){
  if(c.privateBeta||!['kakao','naver'].includes(name)||!reviewedStage(c,review))return false;
  const app=review.social?.[name],prefix=name.toUpperCase();
  return !!app&&evidence(app.callback)&&evidence(app.privacy)&&
    !!app.clientId&&app.clientId===e[prefix+'_CLIENT_ID']&&!!e[prefix+'_CLIENT_SECRET']&&
    /^[a-f0-9]{64}$/.test(e.STAGING_SOCIAL_INVITE||'')&&
    ![e.SESSION_SECRET,e.ENCRYPTION_KEY,e.KAKAO_CLIENT_SECRET,e.NAVER_CLIENT_SECRET,
      e.TOSS_WEBHOOK_SECRET,e.TOSS_SECRET_KEY,e.RESEND_API_KEY,e.SUPABASE_SERVER_SECRET_KEY]
      .some(value=>value?.toLowerCase()===e.STAGING_SOCIAL_INVITE);
}
export function reviewedStagePayment(c,e,review){
  if(!reviewedStage(c,review)||!evidence(review.storage)||c.selected.STORAGE!=='supabase'||
     e.EVIDENCE_STORAGE_APPROVED!=='true'||e.PAYMENT_MODE!=='TEST'||e.PAYMENT_TEST_APPROVED!=='true')return false;
  const merchant=review.toss;
  return !!merchant&&!!merchant.mid&&merchant.mid===e.TOSS_MID&&
    /^test_ck_[A-Za-z0-9_-]+$/.test(merchant.clientKey)&&merchant.clientKey===e.TOSS_CLIENT_KEY&&
    ['utf8','hex'].includes(merchant.encoding)&&merchant.encoding===e.TOSS_WEBHOOK_KEY_ENCODING&&
    ['signatureSample','contract','refund','recovery','operators'].every(k=>evidence(merchant[k]));
}
