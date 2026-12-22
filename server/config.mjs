import {localJourney} from './journey.mjs';
// No process.env wholesale export. Public runtime configuration is served separately.
export const providers = {
  AUTH: ['supabase','mock'], STORAGE: ['supabase','local'], EMAIL: ['resend','outbox'],
  PAYMENT: ['toss','mock'], MAP: ['naver'], MONITORING: ['sentry','local']
};
export const requirements = {
  AUTH:['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVER_SECRET_KEY','SESSION_SECRET','ENCRYPTION_KEY'],
  STORAGE:['SUPABASE_URL','SUPABASE_SERVER_SECRET_KEY'],
  PAYMENT:['TOSS_CLIENT_KEY','TOSS_SECRET_KEY'], EMAIL:['RESEND_API_KEY','EMAIL_FROM'],
  MAP:['NAVER_MAP_CLIENT_ID'], MONITORING:['SENTRY_DSN']
};
// On first deployment the generated URL is only known inside the new service.
// Never infer it from incoming Host headers or for an enabled login/payment flow.
export function hostedOrigin(e){
  if(e.APP_BASE_URL)return e.APP_BASE_URL;
  if(e.APP_ENV!=='staging'||e.RENDER!=='true'||e.RENDER_SERVICE_TYPE!=='web'||
     e.IS_PULL_REQUEST==='true'||e.AUTH_PROVIDER!=='disabled'||e.PAYMENT_PROVIDER!=='disabled'||
     e.PAYMENT_ENABLED!=='false'||e.PUBLIC_SIGNUP_ENABLED!=='false')return;
  const host=e.RENDER_EXTERNAL_HOSTNAME;
  if(typeof host==='string'&&/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.onrender\.com$/.test(host)&&
     e.RENDER_EXTERNAL_URL==='https://'+host)return e.RENDER_EXTERNAL_URL;
}
export function isolatedInvitation(e){
  return e.PUBLIC_SIGNUP_ENABLED==='false'&&(!e.PUBLIC_SOCIAL_SIGNUP_ENABLED||e.PUBLIC_SOCIAL_SIGNUP_ENABLED==='false')&&e.SEARCH_INDEXING!=='enabled'&&
    !['KAKAO_ADMIN_TEST','KAKAO_OWNER_SIGNUP','KAKAO_TRIAL_CAMPAIGNS','TRANSACTION_SEND_ENABLED']
      .some(k=>e[k]==='true')&&!e.STAGING_SOCIAL_INVITE;
}
export function config(e=process.env,{ownerInvite=false}={}) {
  const mode=e.APP_ENV || e.STAMPY_ENV || 'development';
  const hosted=['staging','production'].includes(mode);
  if ((!hosted && !['test','development'].includes(mode)) ||
      (e.STAMPY_ENV && e.STAMPY_ENV!==mode) || (!hosted && e.NODE_ENV==='production'))
    throw Error('Invalid server environment');
  const port=Number(e.PORT || (hosted?3000:8080));
  const max=Number(e.DATABASE_POOL_SIZE || 5);
  if (![port,max].every(Number.isInteger)||port<1||port>65535||max<1||max>50) throw Error('Invalid port/pool');
  const origin=hosted?hostedOrigin(e):'http://127.0.0.1:'+port;
  if(hosted && (!origin || !URL.canParse(origin) || !origin.startsWith('https://') || new URL(origin).origin!==origin ||
      (e.PUBLIC_SITE_URL && e.PUBLIC_SITE_URL!==origin) || (e.API_BASE_URL && e.API_BASE_URL!==origin+'/api/v1')))
    throw Error('HTTPS same-origin required');
  const ssl=e.DATABASE_SSL_MODE || (hosted?'verify-full':'disable');
  if(ssl!=='verify-full' && (hosted||ssl!=='disable')) throw Error('Invalid database TLS mode');
  const url=e.DATABASE_URL;
  if (hosted&&!url) throw Error('DATABASE_URL required');
  if(url){
    if(!URL.canParse(url))throw Error('Invalid database URL');
    const u=new URL(url);
    if(!['postgres:','postgresql:'].includes(u.protocol)||u.search||u.hash||
       (!hosted&&(!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||!u.pathname.startsWith('/stampy_'+mode))) ||
       (hosted&&/^\/stampy_(test|development)/.test(u.pathname))) throw Error('Database isolation required');
  }
  const selected={};
  for(const [key,allowed] of Object.entries(providers)){
    const name=e[key+'_PROVIDER']||'disabled';
    if(name!=='disabled' && (!allowed.includes(name)||(hosted&&name!==allowed[0]))) throw Error('Invalid '+key+' provider');
    selected[key]=name;
  }
  for(const [name,kind] of [['TOSS_CLIENT_KEY','ck'],['TOSS_SECRET_KEY','sk']]){
    if(e[name]&&!e[name].startsWith((mode==='production'?'live':'test')+'_'+kind+'_'))throw Error('Payment key environment mismatch');
  }
  const schema=e.DATABASE_SCHEMA||'public';
  if(!['public','stampy'].includes(schema))throw Error('Invalid database schema');
  const target=hosted?Object.freeze({origin,project:e.SUPABASE_URL,sender:e.EMAIL_FROM,
    database:new URL(url).host+new URL(url).pathname+'/'+schema}):null;
  if(e.PRIVATE_BETA_ENABLED && !['true','false'].includes(e.PRIVATE_BETA_ENABLED))throw Error('Invalid private beta mode');
  const privateBeta=e.PRIVATE_BETA_ENABLED==='true';
  // Free recruitment never creates an order. Legacy coupon orders still need a gateway.
  const betaOrders=selected.PAYMENT==='toss'&&e.PAYMENT_ENABLED==='true'&&
    e.PAYMENT_MODE==='TEST'&&e.PAYMENT_TEST_APPROVED==='true';
  // Only the one-shot CLI may carry owner approval. bootstrap still checks the
  // reviewed recipient, allowed sender and absence of an existing administrator.
  const ownerSetup=ownerInvite===true&&e.APPROVE_OWNER_INVITE==='staging'&&
    !!e.ADMIN_INVITE_EMAIL&&e.ADMIN_INVITE_EMAIL===e.RESEND_ACCOUNT_EMAIL&&
    e.PAYMENT_ENABLED==='false'&&selected.PAYMENT==='disabled';
  const betaOff=selected.PAYMENT==='disabled'&&e.PAYMENT_ENABLED==='false'&&
    (!e.PAYMENT_MODE||e.PAYMENT_MODE==='OFF')&&(!e.PAYMENT_TEST_APPROVED||e.PAYMENT_TEST_APPROVED==='false');
  if(privateBeta&&(mode!=='staging'||schema!=='stampy'||selected.STORAGE!=='supabase'||
      selected.AUTH!=='supabase'||selected.EMAIL!=='resend'||
      !isolatedInvitation(e)||(!betaOrders&&!betaOff)||
      ((ownerInvite||e.APPROVE_OWNER_INVITE||e.ADMIN_INVITE_EMAIL)&&!ownerSetup)||
      e.EMAIL_FROM?.trim().toLowerCase()==='onboarding@resend.dev'||e.AUTH_SEND_ENABLED!=='true'||!e.AUTH_TEST_RECIPIENTS))
    throw Error('Dedicated private beta configuration required');
  const publicSocial=e.PUBLIC_SOCIAL_SIGNUP_ENABLED==='true';
  if(e.PUBLIC_SOCIAL_SIGNUP_ENABLED!==undefined&&!['true','false'].includes(e.PUBLIC_SOCIAL_SIGNUP_ENABLED))
    throw Error('Invalid public social setting');
  if(publicSocial&&(mode!=='production'||privateBeta||!betaOff||e.PUBLIC_SIGNUP_ENABLED!=='true'||
    e.EMAIL_FROM?.trim().toLowerCase()==='onboarding@resend.dev'||!/^([^@\s,]+)@[^@\s,]+\.[a-z]{2,}$/i.test(e.EMAIL_FROM||'')||
    (e.NAVER_PKCE!==undefined&&!['true','false'].includes(e.NAVER_PKCE))||
    e.AUTH_SEND_ENABLED!=='true'||e.FREE_RECRUITMENT_ENABLED!=='true'||selected.EMAIL!=='resend'||
    selected.STORAGE!=='supabase'||e.EVIDENCE_STORAGE_APPROVED!=='true'||e.STAGING_SOCIAL_INVITE||
    [e.KAKAO_OWNER_SIGNUP,e.KAKAO_ADMIN_TEST,e.KAKAO_TRIAL_CAMPAIGNS].includes('true')))
    throw Error('Dedicated public social release required');
  const freeRecruitment=e.FREE_RECRUITMENT_ENABLED==='true';
  if(e.FREE_RECRUITMENT_ENABLED&&!['true','false'].includes(e.FREE_RECRUITMENT_ENABLED))
    throw Error('Invalid free recruitment setting');
  if(freeRecruitment&&(!betaOff||e.PAYMENT_MODE!=='OFF'||Object.keys(e).some(k=>k.startsWith('TOSS_')&&e[k])||
      selected.AUTH!=='supabase'||!(publicSocial||privateBeta||mode==='test'&&selected.EMAIL==='outbox')))
    throw Error('Free recruitment requires isolated membership with payments off');
  return {publicSocial,freeRecruitment,evidenceApproved:e.EVIDENCE_STORAGE_APPROVED==='true',privateBeta,journey:localJourney(e),mode,hosted,origin,port,max,ssl,url,selected,schema,target,
    mapKey:selected.MAP==='naver'?e.NAVER_MAP_CLIENT_ID||'':'',
    location:mode==='test'?'memory://':e.STAMPY_DB_DIR||'.stampy-local/pgdata'};
}
