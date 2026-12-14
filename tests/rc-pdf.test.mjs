import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {config} from '../server/config.mjs';
import {setup,approve,pay} from './helpers/commerce.mjs';
import {runOne} from '../server/queue.mjs';
import {reportPdf} from '../server/reports/reports.mjs';

const image=process.env.STAMPY_PAGED_IMAGE||'stampy:115-paged';
function run(script,env={}){
 const network=env.DATABASE_URL?'container:'+(process.env.STAMPY_LAB_CONTAINER||'stampy-auth-identity-db-1'):'none';
 return execFileSync('docker',['run','--init','--rm','--pull=never','--network',network,
   '--read-only','--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=192m','--cap-drop','ALL','--security-opt','no-new-privileges',
   ...Object.keys(env).flatMap(key=>['-e',key]),image,'node','--input-type=module','-e',script],
   {env:{...process.env,...env},timeout:240000,maxBuffer:16*1024*1024});
}
const extract=input=>execFileSync('pdftotext',['-','-'],{input,encoding:'utf8'}).replace(/\s/g,'');
test('non-root offline container produces concurrent Korean pages, footer and inline graphics, then drains children',()=>{
 const bytes=run(`
   import {smoke} from './scripts/pdf-check.mjs';
   import {readdirSync} from 'node:fs';
   import assert from 'node:assert/strict';
   assert(process.getuid()!==0);
   const reports=await Promise.all([smoke(),smoke()]);
   assert(!readdirSync('/tmp').some(f=>f.startsWith('stampy-pdf-')));
   for(const b of reports){const n=Buffer.alloc(4);n.writeUInt32BE(b.length);process.stdout.write(n);process.stdout.write(b)}
 `);
 let offset=0;
 for(let i=0;i<2;i++){
   const len=bytes.readUInt32BE(offset);offset+=4;
   const pdf=bytes.subarray(offset,offset+len);offset+=len;
   const txt=extract(pdf);
   const pages=Number(execFileSync('pdfinfo',['-'],{input:pdf,encoding:'utf8'}).match(/Pages:\s+(\d+)/)[1]);
   assert(pages>=8);
   for(const v of ['체험단결과보고서','검수완료79','보고서끝','https://example.test/',pages+'/'+pages])assert(txt.includes(v),v);
   assert.match(execFileSync('pdffonts',['-'],{input:pdf,encoding:'utf8'}),/Pretendard/);
   assert.match(execFileSync('pdfimages',['-list','-'],{input:pdf,encoding:'utf8'}),/image\s+32\s+16/);
   console.log('OFFLINE',pages,len);
 }
 assert.equal(offset,bytes.length);
});

test('worker exit, failed retry and restart use the stored snapshot and one authorized PDF',async t=>{
 const ctx=await setup(t),{db,request:r,raw}=ctx;
 const c=await approve(ctx);await pay(ctx,c);
 const path='/business/report-files';
 const report=await r('brand',path,{kind:'interim',campaignIds:[c.id]});
 const ref=path+'/'+report.id;
 const snapshot=(await r('brand',ref)).snapshot;

 const schema=(await db.query('SELECT current_schema() AS name')).rows[0].name;
 const conf=config(),url=new URL(conf.url);
 assert.equal(conf.mode,'test');assert.equal(url.host,'127.0.0.1:55433');assert.equal(url.pathname,'/stampy_test_identity');
 assert.match(schema,/^qa_[a-f0-9]{32}$/);url.port='5432';
 const env={DATABASE_URL:url.href,QA_SCHEMA:schema,APP_ENV:'test',NODE_ENV:'test'};
 const base=`
   import {postgres} from './server/postgres.mjs';
   import {handlers} from './server/jobs.mjs';
   import {runOne} from './server/queue.mjs';
   import {config} from './server/config.mjs';
   const db=postgres(config(),process.env.QA_SCHEMA);
 `;
 await assert.rejects(db.transaction(tx=>reportPdf(Object.assign(tx,{mode:'staging'}),ctx.brand,report.id)),{code:'PDF_PENDING'});
 // The first process exits while holding the queue row. Its uncommitted writes must roll back.
 assert.throws(()=>run(base+`
    await runOne(db,{pdf:async tx=>{await tx.query("INSERT INTO worker_alerts(kind,target) VALUES ('pdf_test','rollback')");process.exit(42)}});
 `,env),{status:42});
 assert.equal((await db.query("SELECT * FROM worker_alerts WHERE kind='pdf_test'")).rowCount,0);
 const failed=await runOne(db,{pdf:async()=>{throw Error('test renderer offline')}});
 assert.equal(failed.status,'pending');
 await db.query("UPDATE background_jobs SET run_at=now() WHERE kind='pdf'");
 const output=run(base+`
   const tasks=handlers({}), render=tasks.pdf;
   tasks.pdf=async(...args)=>{
     try{return await render(...args)}
     catch(error){console.error('Render failed',error.code??error.name);throw error}
   };
   const results=await Promise.all([runOne(db,tasks),runOne(db,tasks)]);
   console.log(results.filter(j=>j?.status==='done').length);await db.close();
 `,env);
 assert.equal(output.toString().trim(),'1');
 assert.equal((await db.query("SELECT * FROM report_renders WHERE status='ready'")).rowCount,1);
 const pdf=Buffer.from(await (await raw('brand',ref+'/pdf')).arrayBuffer()),txt=extract(pdf);
 const csv=await (await raw('brand',ref+'/csv')).text();
 if(process.env.STAMPY_RC_SAMPLE)writeFileSync(process.env.STAMPY_RC_SAMPLE,pdf,{mode:0o600});
 assert(txt.includes(snapshot.title.replace(/\s/g,'')));assert(csv.includes(snapshot.title));
 assert.equal(snapshot.campaigns[0].counts.approved,0);
 assert(csv.includes(snapshot.countLabels.approved));assert(txt.includes('승인완료'));
 assert.equal((await db.query('SELECT count(*) AS n FROM report_download_events')).rows[0].n,'2');
});
