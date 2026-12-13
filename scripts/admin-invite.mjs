import {config} from '../server/config.mjs';
import {connect} from '../server/postgres.mjs';
import {authentication} from '../server/auth/index.mjs';

const c=config();
const db=await connect(c);
try{
  const auth=await authentication(db,c);
  await auth.bootstrap(process.env.ADMIN_INVITE_EMAIL);
  console.log('Invitation queued');
}catch{
  console.error('Invitation unavailable. Check configuration, address and existing administrator.');
  process.exitCode=1;
}finally{await db.close()}

