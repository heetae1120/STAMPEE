import {assertBetaRuntime,assertBetaDatabase} from '../server/beta-boundary.mjs';
import {config} from '../server/config.mjs';
import {connect} from '../server/postgres.mjs';
import {attachAuth} from '../server/providers.mjs';

let db;
try{
  const c=config(process.env,{ownerInvite:true});
  assertBetaRuntime(c);
  db=await connect(c);
  await assertBetaDatabase(db,c);
  const auth=await attachAuth(db,c);
  await auth.bootstrap(process.env.ADMIN_INVITE_EMAIL);
  console.log('Invitation queued');
}catch{
  console.error('Invitation unavailable. Check configuration, address and existing administrator.');
  process.exitCode=1;
}finally{await db?.close()}
