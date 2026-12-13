import {commerceTick} from './commerce/tick.mjs';
import {paymentGateway} from './commerce/gateway.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import {config} from './config.mjs';
import {connect} from './postgres.mjs';
import {handlers,schedule} from './jobs.mjs';
import {runOne} from './queue.mjs';
import {log} from './security.mjs';
import {adapters} from './providers.mjs';

async function main(){
  const c=config();
  if(!c.url)throw Error('Shared PostgreSQL required');
  const db=await connect(c);
  const gateway=paymentGateway(db,c);
  const tasks=handlers(adapters(c));
  let stop=false;
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{stop=true});
  try{
    do{
      await commerceTick(db,gateway,c.mode);
      await schedule(db);
      let job;
      while(!stop && (job=await runOne(db,tasks))){
        if(job.status!=='done')log(job.kind+'_error',c.mode,job.id);
      }
      if(process.argv.includes('--once'))break;
      if(!stop)await wait(5000);
    }while(!stop);
  }finally{await db.close()}
}
main().catch(()=>{log('worker_failure','worker');process.exitCode=1});
