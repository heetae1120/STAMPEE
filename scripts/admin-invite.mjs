import {config} from '../server/config.mjs';
import {connect} from '../server/postgres.mjs';
import {attachAuth} from '../server/providers.mjs';

let db;
try{
  const c=config();
  // One explicitly approved staging owner invitation. Never repeat on restart.
  const e=process.env;
  if(c.mode!=='staging'||!c.hosted||e.PUBLIC_SIGNUP_ENABLED!=='false'||
     e.PAYMENT_ENABLED!=='false'||e.APPROVE_OWNER_INVITE!=='staging'||
     !e.ADMIN_INVITE_EMAIL||e.ADMIN_INVITE_EMAIL!==e.RESEND_ACCOUNT_EMAIL||
     e.ADMIN_INVITE_EMAIL!==e.AUTH_TEST_RECIPIENTS||
     Date.now()>=Date.parse('2026-12-18T03:32:00Z'))throw Error('outside window');
  db=await connect(c);
  const prior=await db.query("SELECT 1 FROM delivery_attempts WHERE template='admin' UNION ALL SELECT 1 FROM members UNION ALL SELECT 1 FROM auth_links WHERE purpose='admin' LIMIT 1");
  if(prior.rows.length)throw Error('already attempted');
  const auth=await attachAuth(db,c);
  await auth.bootstrap(process.env.ADMIN_INVITE_EMAIL);
  console.log('owner_invite_accepted');
}catch{
  console.error('owner_invite_not_confirmed');
  process.exitCode=1;
}finally{await db?.close()}
