import {config} from '../server/config.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {mailbox} from './preview-inbox.mjs';

async function main(){
  const c=config();
  if(!c.journey||!process.send)throw Error();
  await identityProvider(c,process.env).checkSettings();
  const {app,auth,db}=await import('../server/auth/local.mjs');
  if(!process.connected)process.exit(1);
  const close=await mailbox({c,db,auth,dir:c.journey.dir,setup:process.argv.includes('--owner')});
  process.once('disconnect',async()=>{
    await new Promise(resolve=>app.close(resolve));
    await close();
    await db.close();
  });
  process.send('ready');
}
main().catch(()=>process.exit(1));
