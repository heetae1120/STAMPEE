import {halted} from '../../server/launch.mjs';
import {quarantineCopy} from '../../scripts/restore-rehearsal.mjs';
import {assertWorkerTarget} from '../../server/worker-safety.mjs';
import {drainMail} from '../../server/transaction-mail.mjs';
import {restoredLogin} from './restored-login.mjs';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {config} from '../../server/config.mjs';
import {postgres} from '../../server/postgres.mjs';

import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {security} from '../../server/auth/security.mjs';
import {evidenceStorage} from '../../server/storage.mjs';

// Only the generated test schema and its synthetic accounts. Never dump unrelated users.
export async function rehearseRestore(db,t,reader,voucher){
 const c=config(),url=new URL(c.url);
 assert.equal(c.mode,'test');assert.equal(url.host,'127.0.0.1:55433');
 assert.equal(url.pathname,'/stampy_test_identity');
 const schema=(await db.query('SELECT current_schema() AS name')).rows[0].name;
 assert.match(schema,/^qa_[a-f0-9]{32}$/);
 const dest='stampy_test_restore_'+randomUUID().replaceAll('-','');
 const run=(cmd,args,input)=>execFileSync('docker',['exec','-i',process.env.STAMPY_LAB_CONTAINER||'stampy-auth-identity-db-1',cmd,'-U','postgres',...args],{input,maxBuffer:32*1024*1024});
 const start=performance.now();
 const before=await totals(db);
 const intake=async target=>(await target.query(
   'SELECT key,value,version FROM platform_settings WHERE key=ANY($1::text[]) ORDER BY key',[Object.keys(halted)])).rows;
 const original=await intake(db);
 const changes=original.filter(row=>row.value!==halted[row.key]).length;
 assert(changes>0);
 const authSchema=run('pg_dump',['-s','-O','-x','-n','auth','stampy_test_identity']);
 const authRows=await identities(db);
 const evidence=await objects(db,c);
 const backup=run('pg_dump',['-Fc','-n',schema,'stampy_test_identity']);
 run('createdb',[dest]);
 try{
   run('pg_restore',['--exit-on-error','--single-transaction','--no-owner','-d',dest],backup);
   url.pathname='/'+dest;
   const restored=postgres({...c,url:url.href},schema);
   try{
     assert.deepEqual(await totals(restored),before);
     run('psql',['-q','-v','ON_ERROR_STOP=1','-d',dest],authSchema);
     const versions=(await db.query('SELECT version FROM auth.schema_migrations')).rows.map(x=>x.version);
     await restored.query('INSERT INTO auth.schema_migrations(version) SELECT unnest($1::text[])',[versions]);
     for(const {table,data} of authRows){
       const columns=(await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='auth' AND table_name=$1 AND is_generated='NEVER' ORDER BY ordinal_position",[table])).rows.map(r=>'"'+r.column_name+'"').join(',');
       await restored.query('INSERT INTO auth.'+table+' ('+columns+') SELECT '+columns+' FROM jsonb_populate_recordset(NULL::auth.'+table+',$1::jsonb)',[JSON.stringify(data)]);
     }
     const after=await identities(restored);
     // Never include user or password data in an assertion diff.
     assert(JSON.stringify(authRows)===JSON.stringify(after),'identity mismatch');
     await verifyObjects(restored,c,evidence);
     const revoke=['oauth_flows','login_sessions','dev_sessions','auth_links','evidence_tickets'];
     const count=async table=>(await restored.query('SELECT count(*)::int AS n FROM '+table)).rows[0].n;
     for(const k of ['login_sessions','evidence_tickets','measurement_sessions'])assert(await count(k)>0);
     const visits=(await restored.query('SELECT digest FROM measurement_sessions')).rows.map(v=>v.digest);
     await assert.rejects(assertWorkerTarget(restored,'test'),/not eligible/);
     const quarantined=await quarantineCopy(restored,{...c,url:url.href},schema);
     const stopped=await intake(restored);
     assert.deepEqual(stopped,original.map(({key,version,value})=>({
       key,value:halted[key],version:version+Number(value!==halted[key])
     })));
     assert.deepEqual(quarantined,{mail:2,auth:2,tracking:1,controls:changes});
     assert.equal((await restored.query(`SELECT 1 FROM platform_setting_versions v JOIN platform_settings s
       USING(key,version) WHERE v.reason='복원 훈련 격리' AND v.value=s.value`)).rowCount,changes);
     assert.deepEqual(await quarantineCopy(restored,{...c,url:url.href},schema),{mail:0,auth:0,tracking:0,controls:0});
     assert.deepEqual(await intake(restored),stopped);
     assert.deepEqual(await intake(db),original);
     assert.equal((await restored.query("SELECT 1 FROM delivery_attempts WHERE state IN ('queued','sending')")).rowCount,0);
     assert.equal((await restored.query("SELECT 1 FROM conversion_delivery WHERE state='unknown'")).rowCount,1);
     const changed=await restored.query(`SELECT state FROM transaction_mail WHERE state IN ('held','unknown') ORDER BY state`);
     assert.deepEqual(changed.rows,[{state:'held'},{state:'unknown'}]);
     assert.equal((await db.query("SELECT 1 FROM transaction_mail WHERE state IN ('queued','sending')")).rowCount,2);
     let calls=0;
     assert.equal(await drainMail(restored,c,async()=>{calls++}),null);
     assert.equal(calls,0);
     for(const k of revoke)assert.equal(await count(k),0);
     assert.equal((await restored.query('SELECT 1 FROM measurement_sessions WHERE digest=ANY($1)',[visits])).rowCount,0);
     assert.deepEqual(await totals(restored),before);
     await restoredLogin(t,restored,c,dest,reader,voucher);
     console.log('RESTORED',after[0].data.length,after[1].data.length,evidence.length);
     console.log('RECOVERY',JSON.stringify({ms:Math.round(performance.now()-start),bytes:backup.length,...before}));
   }finally{await restored.close()}
 }finally{run('dropdb',[dest])}
}
async function totals(db){
 const tables='members organizations memberships organization_checks campaigns applications business_candidates operations reviews stamp_ledger user_stickers reward_items reward_stock_movements reward_redemptions reward_vouchers commerce_versions commerce_quotes sale_orders sale_rights sale_payments sale_refunds sale_statements consent_events audit_events private_evidence generated_reports report_renders measurement_sessions measurement_events delivery_attempts transaction_mail'.split(' ');
 const counts={};
 for(const table of tables){
   const n=(await db.query('SELECT count(*)::int AS n FROM '+table)).rows[0].n;
   assert(n>0,table);counts[table]=n;
 }
 const [s]=(await db.query(`SELECT (SELECT sum(approved_amount) FROM sale_payments) AS approved,
 (SELECT sum(amount) FROM sale_refunds WHERE state='succeeded') AS refunded,
 (SELECT sum(actual) FROM sale_statements) AS settled,(SELECT sum(amount) FROM stamp_ledger) AS stamps,
 (SELECT sum(stock) FROM reward_items) AS stock,(SELECT sum(delta) FROM reward_stock_movements) AS movements,
 (SELECT count(*) FROM applications WHERE status='selected') AS selected,
 (SELECT md5(string_agg(snapshot::text,',' ORDER BY id)) FROM commerce_quotes) AS prices`)).rows;
 assert.equal(s.stock,s.movements);assert.equal(s.stamps,'0');assert.equal(s.selected,'2');
 assert(+s.approved>+s.refunded);assert.equal(+s.settled,+s.approved-s.refunded-900);
 return {counts,...s};
}

async function identities(db){
 const result=[];
 for(const table of ['users','identities']){
  const key=table==='users'?'id':'user_id';
  const data=(await db.query('SELECT to_jsonb(u) AS entry FROM auth.'+table+' u JOIN accounts a ON a.auth_subject=u.'+key+'::text ORDER BY u.id')).rows.map(r=>r.entry);
  assert(data.length>=5);
  assert(data.every(row=>row.email.endsWith('@example.test')));
  if(table==='users')assert(data.every(row=>row.encrypted_password&&row.email_confirmed_at));
  result.push({table,data});
 }
 return result;
}
async function objects(db,c){
 const list=(await db.query('SELECT id,object_key,size_bytes FROM private_evidence ORDER BY id')).rows;
 const archive=[];
 for(const f of list)archive.push({...f,bytes:await evidenceStorage(c,{}).get(f.object_key)});
 return archive;
}
async function verifyObjects(db,c,archive){
 const dir=await mkdtemp(join(tmpdir(),'stampy-restore-'));
 try{
  const vault=security(c,process.env),store=evidenceStorage(c,{},dir);
  for(const {id,object_key:key,bytes} of archive){
   const row=(await db.query('SELECT object_key,size_bytes FROM private_evidence WHERE id=$1',[id])).rows[0];
   assert.equal(row.object_key,key);
   await writeFile(join(dir,key),bytes,{flag:'wx',mode:0o600});
   const restored=await store.get(row.object_key);
   assert(bytes.equals(restored));
   const body=vault.decrypt('file:'+id,restored.toString('base64'),true);
   assert.equal(body.length,Number(row.size_bytes));assert.equal(body.subarray(0,3).toString('hex'),'ffd8ff');
   assert.throws(()=>vault.decrypt('file:'+randomUUID(),restored.toString('base64'),true));
  }
 }finally{await rm(dir,{recursive:true,force:true})}
}
