// There is no client-controlled clock or arbitrary URL/port option.
import {readFileSync} from 'node:fs';

export function journeyTarget(name){
  const qa=/^qa-[a-f0-9]{16}$/.test(name);
  if(typeof name!=='string'||!qa&&name!=='journey')throw Error('Unknown local lab');
  const port=qa?3501:3500,pg=qa?55444:55443,auth=qa?59988:59989;
  return {port,pg,auth,dir:'.stampy-local/'+name,namespace:qa?'qa_':'journey_',
    authUrl:'http://127.0.0.1:'+auth,origin:'http://127.0.0.1:'+port};
}

export function localJourney(e){
  if(!e.STAMPY_JOURNEY)return;
  const j=journeyTarget(e.STAMPY_JOURNEY);
  if(e.APP_ENV!=='test'||e.PAYMENT_ENABLED!=='true'||e.PORT!==String(j.port)||e.SUPABASE_AUTH_URL!==j.authUrl||
     e.DATABASE_URL!==`postgresql://postgres:${e.LAB_PASSWORD}@127.0.0.1:${j.pg}/stampy_test_journey`||
     !/^[0-9a-f]{64}$/.test(e.LAB_PASSWORD)||e.DATABASE_SCHEMA||e.SUPABASE_URL||e.APP_BASE_URL||
     e.EMAIL_PROVIDER!=='outbox'||e.AUTH_PROVIDER!=='supabase'||e.PAYMENT_PROVIDER!=='mock'||
     e.PAYMENT_MODE!=='MOCK'||e.TOSS_CLIENT_KEY||e.TOSS_SECRET_KEY||e.RESEND_API_KEY||
     e.MAP_PROVIDER||e.STORAGE_PROVIDER)throw Error('Isolated local journey required');
  return j;
}

export function campaignTime(j,real){
  if(!j)return real;
  try{
    const value=readFileSync(j.dir+'/clock','utf8');
    if(value==='live')return real;
    if(new Date(value).toISOString()!==value)throw Error('Invalid clock');
    return value;
  }catch(error){if(error.code==='ENOENT')return real;throw error}
}

// Keep identity, MFA, purchases, quotes, privacy, audit and commerce deadlines on wall time.
export const campaignRoute=/^\/(?:campaigns|manage|me\/(?:applications|activity|notifications)|business\/(?:campaigns|notifications|commerce\/orders\/[^/]+\/publish)|reviewer\/(?:recommendations|bookmarks|inbox|calendar|applications)|admin\/(?:overview|console\/(?:dashboard|inbox|automation)))(?:\/|$)/;
