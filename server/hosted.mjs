import {attachAuth} from './providers.mjs';
import {config} from './config.mjs';
import {connect} from './postgres.mjs';
import {createAppServer} from './http.mjs';
import {log} from './security.mjs';
import {access} from 'node:fs/promises';

async function main(){
  const runtime=config();
  if(!runtime.hosted)throw Error('Hosted configuration required');
  await access('dist/index.html');
  const db=await connect(runtime);
  try{
    if(runtime.selected.AUTH==='supabase')await attachAuth(db,runtime);
  }catch(error){
    await db.close();
    throw error;
  }
  const server=createAppServer(db,{runtime,mode:runtime.mode,reportError:(_,id)=>log('api_error',runtime.mode,id)});
  server.listen(runtime.port,'0.0.0.0');
  for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>server.close(()=>db.close()));
}
main().catch(()=>{log('startup_failure','hosted');process.exitCode=1});
