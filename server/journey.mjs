// There is no client-controlled clock or arbitrary URL/port option.
import {readFileSync} from 'node:fs';

export function journeyTarget(name){
  const qa=/^(?:(?:members|free|social)-)?qa-[a-f0-9]{16}$/.test(name);
  if(typeof name!=='string'||!qa&&!['journey','members','beta','free','social'].includes(name))throw Error('Unknown local lab');
  const social=name==='social'||name.startsWith('social-qa-');
  const free=social||name==='free'||name.startsWith('free-qa-');
  const members=name==='members'||name.startsWith('members-qa-');
  // Keep disposable QA listeners below Linux's default ephemeral range.
  // Outbound DB connections can otherwise hold these ports in TIME_WAIT.
  const [port,pg,auth,namespace]=social
    ? (qa?[3901,25451,25981,'social_qa_']:[3900,25450,25982,'social_'])
    :free
    ? (qa?[3801,25449,25983,'free_qa_']:[3800,25448,25984,'free_'])
    : name==='beta'?[3700,55447,59985,'beta_']:members
    ? (qa?[3601,25446,25986,'members_qa_']:[3600,55445,59987,'members_'])
    : (qa?[3501,25444,25988,'qa_']:[3500,55443,59989,'journey_']);
  return {port,pg,auth,dir:'.stampy-local/'+name,namespace,members,free,social,
    authUrl:'http://127.0.0.1:'+auth,origin:'http://127.0.0.1:'+port};
}

export function localJourney(e){
  if(!e.STAMPY_JOURNEY)return;
  const j=journeyTarget(e.STAMPY_JOURNEY);
  const free=e.FREE_RECRUITMENT_ENABLED==='true';
  if(j.free!==free)
    throw Error('Separate free recruitment lab required');
  const payment=j.members||free
    ? e.PAYMENT_ENABLED==='false'&&e.PAYMENT_MODE==='OFF'&&e.PAYMENT_PROVIDER==='disabled'
    : e.PAYMENT_ENABLED==='true'&&e.PAYMENT_MODE==='MOCK'&&e.PAYMENT_PROVIDER==='mock';
  if((j.members||free)&&Object.keys(e).some(key=>e[key]&&/^(KAKAO_|NAVER_|TOSS_|RESEND_)/i.test(key)))
    throw Error('External providers are disabled for local membership');
  if(e.APP_ENV!=='test'||!payment||e.PORT!==String(j.port)||e.SUPABASE_AUTH_URL!==j.authUrl||
     e.DATABASE_URL!==`postgresql://postgres:${e.LAB_PASSWORD}@127.0.0.1:${j.pg}/stampy_test_journey`||
     !/^[0-9a-f]{64}$/.test(e.LAB_PASSWORD)||e.DATABASE_SCHEMA||e.SUPABASE_URL||e.APP_BASE_URL||
     e.EMAIL_PROVIDER!=='outbox'||e.AUTH_PROVIDER!=='supabase'||
     e.TOSS_CLIENT_KEY||e.TOSS_SECRET_KEY||e.RESEND_API_KEY||
     e.MAP_PROVIDER||e.STORAGE_PROVIDER)throw Error('Isolated local journey required');
  return j;
}

export function campaignTime(j,real){
  if(!j||j.members)return real;
  try{
    const value=readFileSync(j.dir+'/clock','utf8');
    if(value==='live')return real;
    if(new Date(value).toISOString()!==value)throw Error('Invalid clock');
    return value;
  }catch(error){if(error.code==='ENOENT')return real;throw error}
}

// Keep identity, MFA, purchases, quotes, privacy, audit and commerce deadlines on wall time.
export const campaignRoute=/^\/(?:campaigns|manage|me\/(?:applications|activity|notifications)|business\/(?:campaigns|notifications|commerce\/orders\/[^/]+\/publish)|reviewer\/(?:dashboard|recommendations|bookmarks|inbox|calendar|applications)|admin\/(?:overview|console\/(?:dashboard|inbox|automation|operations$)))(?:\/|$)/;
