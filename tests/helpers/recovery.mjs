import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {config} from '../../server/config.mjs';
import {postgres} from '../../server/postgres.mjs';

// Only the generated test schema, no auth service schema. No dump file on disk.
export async function rehearseRestore(db){
 const c=config(),url=new URL(c.url);
 assert.equal(c.mode,'test');assert.equal(url.host,'127.0.0.1:55433');
 assert.equal(url.pathname,'/stampy_test_identity');
 const schema=(await db.query('SELECT current_schema() AS name')).rows[0].name;
 assert.match(schema,/^qa_[a-f0-9]{32}$/);
 const dest='stampy_test_restore_'+randomUUID().replaceAll('-','');
 const run=(cmd,args,input)=>execFileSync('docker',['exec','-i','stampy-auth-identity-db-1',cmd,'-U','postgres',...args],{input,maxBuffer:32*1024*1024});
 const start=performance.now();
 const before=await totals(db);
 const backup=run('pg_dump',['-Fc','-n',schema,'stampy_test_identity']);
 run('createdb',[dest]);
 try{
   run('pg_restore',['--exit-on-error','--single-transaction','--no-owner','-d',dest],backup);
   url.pathname='/'+dest;
   const restored=postgres({...c,url:url.href},schema);
   try{
     assert.deepEqual(await totals(restored),before);
     console.log('RECOVERY',JSON.stringify({ms:Math.round(performance.now()-start),bytes:backup.length,...before}));
   }finally{await restored.close()}
 }finally{run('dropdb',[dest])}
}
async function totals(db){
 const tables='members organizations memberships organization_checks campaigns applications business_candidates operations reviews stamp_ledger user_stickers reward_items reward_stock_movements reward_redemptions commerce_versions commerce_quotes sale_orders sale_rights sale_payments sale_refunds sale_statements consent_events audit_events private_evidence generated_reports report_renders'.split(' ');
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
