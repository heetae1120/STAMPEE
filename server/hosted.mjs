import {privateBetaApproved} from './activation.mjs';
import {attachAuth} from './providers.mjs';
import {config} from './config.mjs';
import {connect} from './postgres.mjs';
import {createAppServer} from './http.mjs';
import {log} from './security.mjs';
import {access} from 'node:fs/promises';
import {failureKind} from './hosted-connection.mjs';
import {checkWindow,kakaoCheck} from './auth/kakao-check.mjs';
import {ownerCheckEnabled,ownerTrialEnabled} from './auth/kakao-owner.mjs';

let phase='config';
async function main(){
  const runtime=config();
  if(!runtime.hosted)throw Error('Hosted configuration required');
  if(runtime.privateBeta&&!privateBetaApproved(runtime))throw Error('Private enrollment review required');
  phase='bundle';
  await access('dist/index.html');
  phase='database';
  const db=await connect(runtime);
  phase='auth';
  try{
    // Disabling private mode must never expose a beta database as a public catalogue.
    if(!runtime.privateBeta&&(await db.query("SELECT 1 FROM audit_events WHERE action='beta.signup' AND changes->>'privateBeta'='true' LIMIT 1")).rowCount)
      throw Error('Private database binding required');
    if(runtime.selected.AUTH==='supabase')await attachAuth(db,runtime);
  }catch(error){
    await db.close();
    throw error;
  }
  phase='listen';
  const server=createAppServer(db,{runtime,mode:runtime.mode,reportError:(_,id)=>log('api_error',runtime.mode,id)});
  server.listen(runtime.port,'0.0.0.0');
  if(runtime.mode==='staging'&&process.env.KAKAO_ADMIN_TEST==='true'){
    log(ownerCheckEnabled(runtime,process.env)?'kakao_admin_test_ready':'kakao_admin_test_disabled',runtime.mode);
    if(process.env.KAKAO_OWNER_SIGNUP==='true')
      log(ownerTrialEnabled(runtime,process.env)?'kakao_owner_signup_ready':'kakao_owner_signup_disabled',runtime.mode);
  }
  if(checkWindow(runtime,process.env)){
    const {KAKAO_CLIENT_ID:id,KAKAO_CLIENT_SECRET:secret}=process.env;
    if(!secret?.trim()||id===secret||secret.trim()!==secret)log('kakao_preflight_check_pair',runtime.mode);
    else void kakaoCheck(runtime.origin,id).then(result=>log('kakao_preflight_'+result,runtime.mode));
  }
  for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>server.close(()=>db.close()));
}
main().catch(error=>{log('startup_failure_'+phase+'_'+failureKind(error),'hosted');process.exitCode=1});
