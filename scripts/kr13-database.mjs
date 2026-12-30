// One-shot setup on a new, dedicated Supabase database. Never used by server startup.
// check and verify are read-only. Neither an application DSN nor an env toggle can install it.
import {readFile} from 'node:fs/promises';
import {postgres} from '../server/postgres.mjs';
import {migrate,verifyMigrationHistory} from '../server/db.mjs';
import {isTrialProject} from './kr12-readiness.mjs';
import {inspectRuntime} from './kr9-deploy.mjs';

export function databaseTarget(action,ref,e){
  if(!['check','install','verify'].includes(action)||!/^[a-z0-9]{20}$/.test(ref??'')||
    e.APP_ENV!=='production'||e.APP_BASE_URL!=='https://stampee.co.kr'||e.DATABASE_SCHEMA!=='stampy'||
    e.DATABASE_SSL_MODE!=='verify-full'||e.SUPABASE_URL!=='https://'+ref+'.supabase.co'||isTrialProject(e.SUPABASE_URL)||
    (action==='install'?e.APPROVE_MIGRATION!=='production':!!e.APPROVE_MIGRATION)||
    e.RENDER||e.PUBLIC_SIGNUP_ENABLED==='true'||e.PAYMENT_ENABLED==='true')
    throw Error('TARGET');
  const runtime=action==='verify',role=runtime?'stampy_runtime':'postgres';
  const url=runtime?e.DATABASE_URL:e.STAMPEE_SETUP_URL;
  if(!url||!URL.canParse(url)||(runtime?e.STAMPEE_SETUP_URL:e.DATABASE_URL))throw Error('CREDENTIAL');
  const u=new URL(url);
  const direct=u.hostname==='db.'+ref+'.supabase.co'&&u.username===role;
  const pool=/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(u.hostname)&&u.username===role+'.'+ref;
  if(!['postgresql:','postgres:'].includes(u.protocol)||u.href!==url||!u.password||/[?#]/.test(url)||
    u.pathname!=='/postgres'||u.port!=='5432'||!(direct||pool))throw Error('CONNECTION');
  return {url,max:1,mode:'production',hosted:true,publicSocial:true,schema:'stampy',ssl:'verify-full'};
}

// No inspection of individual identities or object contents. A missing catalog or
// insufficient permissions also blocks the operation.
async function requireEmpty(tx){
  const {rows:[state]}=await tx.query(`SELECT
    current_database()='postgres' AND current_user='postgres' AND session_user=current_user
    AND to_regnamespace('stampy') IS NULL AND to_regrole('stampy_runtime') IS NULL
    AND NOT EXISTS(SELECT 1 FROM auth.users)
    AND NOT EXISTS(SELECT 1 FROM storage.buckets)
    AND NOT EXISTS(SELECT 1 FROM storage.objects)
    AND NOT EXISTS(SELECT FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
      WHERE n.nspname !~ '^pg_' AND n.nspname NOT IN ('information_schema','auth','storage',
        'realtime','_realtime','supabase_migrations','supabase_functions')
      AND c.relkind IN ('r','p','v','m','f','S') AND NOT EXISTS(SELECT FROM pg_depend d
        WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e')) AS empty`);
  if(!state?.empty)throw Error('NOT_EMPTY');
}

export async function prepareDatabase(db,action){
  if(action==='verify'){
    await inspectRuntime(db,{mode:'production',hosted:true,publicSocial:true});
    return 'RUNTIME_VERIFIED';
  }
  if(!['check','install'].includes(action))throw Error('ACTION');
  return db.transaction(async tx=>{
    if(action==='check')await tx.exec('SET TRANSACTION READ ONLY');
    await tx.exec("SET LOCAL lock_timeout='5s'");
    await tx.exec('SET LOCAL search_path TO pg_catalog');
    // Even a misconfigured RLS policy must not give us a false "empty" result.
    await tx.exec('SET LOCAL row_security=off');
    if(action==='install')await tx.query('SELECT pg_advisory_xact_lock(925091)');
    await requireEmpty(tx);
    if(action==='check')return 'EMPTY_ONLY';
    await tx.exec('CREATE SCHEMA stampy');
    await tx.exec('REVOKE ALL ON SCHEMA stampy FROM PUBLIC');
    await tx.exec('CREATE ROLE stampy_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS');
    await tx.exec('SET LOCAL search_path TO stampy');
    await migrate({transaction:run=>run(tx)},{mode:'production'});
    // Run the existing grant policy in the SAME transaction as all migrations.
    const file=await readFile(new URL('./identity-grants.sql',import.meta.url),'utf8');
    const sql=file.match(/^BEGIN;\s*\n([\s\S]+)\nCOMMIT;\s*$/m)?.[1];
    if(!sql||/^\s*(BEGIN|COMMIT|ROLLBACK);/im.test(sql))throw Error('GRANT_FILE');
    await tx.exec(sql);
    await verifyMigrationHistory(tx);
    const {rows:[result]}=await tx.query(`SELECT NOT EXISTS(
      SELECT FROM pg_tables WHERE schemaname='stampy' AND NOT rowsecurity)
      AND NOT EXISTS(SELECT FROM members) AND NOT EXISTS(SELECT FROM accounts)
      AND NOT EXISTS(SELECT FROM service_products WHERE active)
      AND (SELECT mode FROM runtime_environment)='production' AS ok`);
    if(!result?.ok)throw Error('INSTALL_CHECK');
    return 'INSTALLED_LOCKED';
  });
}

if(import.meta.main){
  let db;
  try{
    const [action,ref,...extra]=process.argv.slice(2);
    if(extra.length)throw Error();
    db=postgres(databaseTarget(action,ref,process.env));
    console.log(await prepareDatabase(db,action));
  }catch(error){
    const code=['TARGET','CREDENTIAL','CONNECTION','NOT_EMPTY','GRANT_FILE','INSTALL_CHECK'].includes(error.message)
      ?error.message:'DATABASE';
    console.error('BLOCKED '+code);
    process.exitCode=1;
  }finally{await db?.close()}
}
