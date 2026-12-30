import {assertBetaRuntime,assertBetaDatabase} from './beta-boundary.mjs';
import {attachAuth} from './providers.mjs';
import {config} from './config.mjs';
import {connectWeb} from './staging-cutover.mjs';
import {createAppServer} from './http.mjs';
import {log} from './security.mjs';
import {access} from 'node:fs/promises';
import {failureKind} from './hosted-connection.mjs';
import {checkWindow,kakaoCheck} from './auth/kakao-check.mjs';
import {ownerCheckEnabled,ownerTrialEnabled} from './auth/kakao-owner.mjs';
import {mailProbe} from './auth/mail-probe.mjs';

let phase='config';
async function main(){
  const runtime=config();
  if(!runtime.hosted)throw Error('Hosted configuration required');
  assertBetaRuntime(runtime);
  phase='bundle';
  await access('dist/index.html');
  phase='database';
  const db=await connectWeb(runtime);
  phase='auth';
  try{
    await assertBetaDatabase(db,runtime);
    if(runtime.selected.AUTH==='supabase')await attachAuth(db,runtime);
  }catch(error){
    await db.close();
    throw error;
  }
  phase='listen';
  const server=createAppServer(db,{runtime,mode:runtime.mode,reportError:(_,id)=>log('api_error',runtime.mode,id)});
  server.listen(runtime.port,'0.0.0.0');
  if(runtime.mode==='staging'&&process.env.STAMPEE_MAIL_CHECK_SHA){
    server.once('listening',()=>void mailProbe(db,runtime,process.env)
      .then(state=>log('owner_mail_check_'+state,runtime.mode))
      .catch(()=>log('owner_mail_check_inconclusive',runtime.mode)));
  }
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
