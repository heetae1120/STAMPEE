import {once} from 'node:events';
import {createAppServer} from '../server/http.mjs';
import {connect} from '../server/postgres.mjs';
import {attachAuth} from '../server/providers.mjs';
import {log} from '../server/security.mjs';
import {config} from '../server/config.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {mailbox} from './preview-inbox.mjs';

export function previewConfig(env,args){
  const c=config(env);
  if(!c.journey||c.hosted||c.mode!=='test')throw Error('Local preview required');
  if(c.journey.members&&args.length)throw Error('Email membership only');
  if(args.includes('--private-beta')||c.journey.namespace==='beta_'){
    if(args.some(a=>!['--private-beta','--owner'].includes(a))||!['beta_','qa_'].includes(c.journey.namespace))
      throw Error('Dedicated private beta required');
    c.privateBeta=true;
  }
  if(args.includes('--beta')){
    if(args.includes('--social')||args.includes('--mock-card'))throw Error('Beta requires local email and free orders');
    c.journey.beta=true;
  }
  if(args.includes('--mock-card')){
    if(env.STAMPY_JOURNEY!=='journey'||Object.entries(env).some(([k,v])=>v&&/^(TOSS_|RESEND_|KAKAO_|NAVER_)/i.test(k)))
      throw Error('Manual local preview required');
    c.journey.mockCard=true;
  }
  return c;
}

async function main(){
  if(!process.send)throw Error();
  const c=previewConfig(process.env,process.argv.slice(2));
  await identityProvider(c,process.env).checkSettings();
  const mock=process.argv.includes('--social')?await (await import('./journey-oauth.mjs')).journeyOAuth(process.env):null;
  const db=await connect(c);
  const auth=await attachAuth(db,c,{env:process.env,mock:mock?.origin});
  const app=createAppServer(db,{mode:c.mode,runtime:c,reportError:(_,id)=>log('api_error',c.mode,id)});
  app.listen(c.port,'127.0.0.1');
  await once(app,'listening');
  if(!process.connected)process.exit(1);
  const close=await mailbox({c,db,auth,dir:c.journey.dir,setup:process.argv.includes('--owner')});
  async function stop(){
    if(stop.started)return;
    stop.started=true;
    await mock?.close();
    await new Promise(resolve=>{
      app.close(resolve);
      // Chromium can leave speculative idle connections open during teardown.
      const timer=setTimeout(()=>app.closeAllConnections(),3000);
      timer.unref();
      app.once('close',()=>clearTimeout(timer));
    });
    await close();
    await db.close();
    if(process.connected)process.disconnect();
  }
  for(const signal of ['disconnect','SIGINT','SIGTERM'])process.once(signal,stop);
  process.send('ready');
}
if(import.meta.main)main().catch(()=>process.exit(1));
