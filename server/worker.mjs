import {checkIsolation} from './auth/isolation.mjs';
import {assertWorkerTarget} from './worker-safety.mjs';
import {assertBetaRuntime,assertBetaDatabase} from './beta-boundary.mjs';
import {campaignTime} from './journey.mjs';
import {conversionDelivery} from './conversion-delivery.mjs';
import {drainMail} from './transaction-mail.mjs';
import {pruneExpired} from './auth/security.mjs';
import {recoverObject,recoverIdentities} from './intents.mjs';
import {identityProvider} from './auth/provider.mjs';
import {evidenceStorage} from './storage.mjs';
import {authorized} from './activation.mjs';
import {refreshStates} from './campaigns.mjs';
import {commerceTick} from './commerce/tick.mjs';
import {paymentGateway} from './commerce/gateway.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import {config} from './config.mjs';
import {connect,transientDatabaseError} from './postgres.mjs';
import {recordFailure} from './operation-health.mjs';
import {handlers,schedule} from './jobs.mjs';
import {runOne} from './queue.mjs';
import {log} from './security.mjs';
import {adapters} from './providers.mjs';

let stop=false;
const shutdown=()=>{stop=true};
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,shutdown);
if(process.send)process.once('disconnect',shutdown);

async function main(recovering){
  const c=config();
  if(!c.url)throw Error('Shared PostgreSQL required');
  assertBetaRuntime(c);
  const db=await connect(c);
  try{
    await assertWorkerTarget(db,c.mode);
    if(c.hosted&&c.selected.AUTH==='supabase')await db.transaction(checkIsolation);
    await assertBetaDatabase(db,c);
  }
  catch(error){await db.close();throw error}
  const gateway=paymentGateway(db,c);
  const campaignClock=()=>campaignTime(c.journey,new Date().toISOString());
  const tasks=handlers(adapters(c),campaignClock);
  let recoveryDue=0;
  const failed=(category='internal')=>recordFailure(db,c.mode,{scope:'worker',category});
  if(recovering){
    await failed('unavailable');
    log('worker_database_reconnected',c.mode);
  }
  try{
    while(!stop){
      if(c.freeRecruitment){
        await db.transaction(tx=>refreshStates(Object.assign(tx,{mode:c.mode,runtime:c,gateway}),campaignClock()));
      }else await commerceTick(db,gateway,c.mode,undefined,campaignClock());
      await schedule(db);
      if(Date.now()>=recoveryDue){
        recoveryDue=Date.now()+60000;
        try{
          const local=c.mode==='test'&&c.selected.AUTH==='supabase'&&!c.hosted;
          if(local||authorized(c,'evidence'))await recoverObject(db,evidenceStorage(c,process.env));
          if(local||authorized(c,'identity')){
            await pruneExpired(db);
            const summary=await recoverIdentities(db,identityProvider(c,process.env));
            if(summary.review)log('identity_review',c.mode);
          }
        }catch(error){if(transientDatabaseError(error))throw error;await failed();log('recovery_pending',c.mode)}
      }
      try{
        for(let i=0;i<10&&!stop;i++)if(!await drainMail(db,c))break;
      }catch(error){if(transientDatabaseError(error))throw error;await failed();log('mail_worker_error',c.mode)}
      try{await conversionDelivery(db,c,process.env)}catch(error){if(transientDatabaseError(error))throw error;await failed();log('conversion_worker_error',c.mode)}
      let job;
      // Refresh the pulse and schedules even when the queue never empties.
      for(let i=0;i<20&&!stop&&(job=await runOne(db,tasks));i++){
        if(job.status!=='done'){await failed();log(job.kind+'_error',c.mode,job.id)}
      }
      if(c.journey&&process.connected)process.send('pulse');
      if(process.argv.includes('--once'))break;
      if(!stop)await wait(5000);
    }
  }catch(error){
    if(!transientDatabaseError(error))await failed();
    throw error;
  }finally{await db.close()}
}
// Reopen the pool and recheck schema history, environment binding, permissions
// and invitation isolation before doing any work on a recovered connection.
async function supervise(){
  let delay=1000;
  while(!stop){
    try{return await main(delay>1000)}
    catch(error){
      if(process.argv.includes('--once')||!transientDatabaseError(error))throw error;
      log('worker_database_unavailable','worker');
      if(!stop)await wait(delay);
      delay=Math.min(15000,delay*2);
    }
  }
}
supervise().catch(()=>{log('worker_failure','worker');process.exitCode=1});
