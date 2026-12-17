import { mailbox } from './preview-inbox.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
import { config } from '../server/config.mjs';

const c=config();
const pg=new URL(c.url);
const authOrigin='http://127.0.0.1:59999';
if(c.mode!=='test'||c.hosted||c.origin!=='http://127.0.0.1:3400'||
   pg.host!=='127.0.0.1:55433'||pg.pathname!=='/stampy_test_identity'||
   c.selected.EMAIL!=='outbox'||process.env.SUPABASE_AUTH_URL!==authOrigin)
  throw Error('로컬 인증 실습 환경에서만 실행할 수 있습니다.');

for(let n=0;;n++){
  const ready=await fetch(authOrigin+'/health',{redirect:'error',signal:AbortSignal.timeout(2000)}).catch(()=>null);
  if(ready?.ok)break;
  if(n>=45)throw Error('로컬 인증 서버가 준비되지 않았습니다.');
  await sleep(1000);
}

// Membership preview must never open checkout, even in the local lab.
Object.assign(process.env,{PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',PAYMENT_ENABLED:'false'});
const {app,db,auth}=await import('../server/auth/local.mjs');
const setup=process.argv.includes('--owner');
try{
  const stop=await mailbox({db,auth,c,setup});
  app.once('close',stop);
}catch(error){
  app.close();await db.close();
  throw error;
}
