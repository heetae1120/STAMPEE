import {setTimeout as wait} from 'node:timers/promises';
import {connect} from './postgres.mjs';

// Let the old instance serve while the owner applies 035–039 atomically.
// Each failed connect closes its pool. Never apply SQL or start the HTTP
// listener until the full migration history and environment have matched.
export async function connectWeb(c,open=connect,sleep=wait){
  const canWait=c.hosted && c.mode==='staging' && !c.privateBeta && !c.publicSocial &&
    c.origin==='https://stampy-staging.onrender.com' && c.schema==='stampy';
  for(let attempt=0;;attempt++){
    try{return await open(c,false)}
    catch(error){
      if(!canWait || attempt>=24 || error.message!=='Pending migration: 035_reward_delivery.sql')throw error;
      await sleep(5000);
    }
  }
}
