import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolated} from './helpers/postgres.mjs';
import {start,standardCampaign} from './helpers/server.mjs';
import {migrate,openDatabase} from '../server/db.mjs';
import {summary,restore,snapshot} from '../server/transfer.mjs';
import {enqueue,runOne} from '../server/queue.mjs';
import {handlers} from '../server/jobs.mjs';
import {adapters} from '../server/providers.mjs';
import {config} from '../server/config.mjs';
import {createAppServer} from '../server/http.mjs';
import http from 'node:http';

const users={ops:'operator',rookie:'rookie',active:'active',excellent:'excellent',owner:'active-business'};
test('upgrade preserves records, FK and PK checks, rollback and checksum',async t=>{
  const db=await isolated(t,{through:'009_analytics_reporting.sql'});
  await db.exec("INSERT INTO accounts(id,nickname) VALUES('legacy','test')");
  await migrate(db);
  await migrate(db,{checkOnly:true});
  await assert.rejects(db.exec("INSERT INTO accounts(id,nickname) VALUES('legacy','duplicate')"),{code:'23505'});
  await assert.rejects(db.exec("INSERT INTO stamp_wallets VALUES('absent')"),{code:'23503'});
  await assert.rejects(db.transaction(async tx=>{
    await tx.exec("DELETE FROM accounts WHERE id='legacy'");
    throw Error('abort');
  }),/abort/);
  assert.equal((await db.query('SELECT * FROM accounts')).rows[0].id,'legacy');
  await db.exec("UPDATE schema_migrations SET checksum='changed' WHERE name LIKE '009%'");
  await assert.rejects(migrate(db),/checksum/);
});

test('native concurrent applications, selection, review, redemption and refund',async t=>{
  const ctx=await start(t);
  assert(ctx.db.native);
  const {db,login,raw,request}=ctx;
  await login(users);
  const race={...ctx,request:async(who,path,body,...rest)=>{
    if(!(/\/applications$|\/selection$/.test(path)||body?.decision==='approved'))return request(who,path,body,...rest);
    const responses=await Promise.all([raw(who,path,body),raw(who,path,body)]);
    assert.deepEqual(responses.map(r=>r.status).sort(),path.endsWith('/applications')?[200,409]:[200,200]);
    return responses.find(r=>r.status===200).data;
  }};
  const {campaign}=await standardCampaign(race);
  const count=async name=>(await db.query('SELECT count(*)::int n FROM '+name)).rows[0].n;
  assert.equal(await count('stamp_ledger'),1);
  assert.equal(await count('user_stickers'),1);
  assert.equal(await count('operations'),2);
  await request('ops','/admin/console/rewards',{id:'tea',name:'tea',description:'',cost:1,active:true,perAccountLimit:null,reason:'QA'});
  await request('ops','/admin/console/rewards/tea/stock',{delta:1,reason:'QA',idempotencyKey:'stock-test'});
  const results=await Promise.all([1,2].map(i=>raw('rookie','/reviewer/rewards/tea/redeem',{idempotencyKey:'exchange-'+i})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const id=results.find(r=>r.status===200).data.id;
  await Promise.all([1,2].map(()=>request('rookie','/reviewer/redemptions/'+id+'/cancel',{})));
  const report=await db.transaction(summary);
  assert.equal(report.stock[0].stock,1);
  assert.equal(report.counts.stamp_ledger,3);
  assert.equal(report.ledger[0].balance,'3');
  const pdf=await request('owner','/business/report-files',{kind:'interim',campaignIds:[campaign.id]});
  const [job,download]=await Promise.all([
    runOne(db,handlers({})),raw('owner','/business/report-files/'+pdf.id+'/pdf')
  ]);
  assert.equal(job.status,'done');
  assert.equal(download.bytes.subarray(0,5).toString(),'%PDF-');
  assert.equal(await count('report_renders'),1);
});

test('PGlite to PostgreSQL with dry run, duplicate rejection and API equivalence',async t=>{
  const source=await start(t,{database:await openDatabase('memory://')});
  await source.login(users);
  await standardCampaign(source);
  const copy=await snapshot(source.db);
  const target=await isolated(t);
  await restore(target,copy);
  assert.equal((await target.query('SELECT * FROM accounts')).rows.length,0);
  const invalid=structuredClone(copy);
  invalid.data.accounts[1]=invalid.data.accounts[0];
  await assert.rejects(restore(target,invalid),{code:'23505'});
  await restore(target,copy,false);
  const dest=await start(t,{database:target,base:source.clock.now.getTime()});
  assert.deepEqual(await dest.request('visitor','/campaigns'),await source.request('visitor','/campaigns'));
  await assert.rejects(restore(target,copy,false),/Fresh/);
});

test('independent consumers, transactional retry, failed jobs and recovery',async t=>{
  const db=await isolated(t);
  await db.exec("INSERT INTO accounts(id,nickname) VALUES('qa','test')");
  const tasks=handlers(adapters(config({APP_ENV:'test',EMAIL_PROVIDER:'outbox'})));
  for(let i=0;i<2;i++)await enqueue(db,'email','same',{template:'due',accountId:'qa'});
  const results=await Promise.all([runOne(db,tasks),runOne(db,tasks)]);
  assert.equal(results.filter(r=>r?.status==='done').length,1);
  assert.equal((await db.query('SELECT * FROM email_outbox')).rows.length,1);
  await enqueue(db,'reconcile','failed');
  for(const state of ['pending','pending','failed']){
    assert.equal((await runOne(db,tasks)).status,state);
    await db.exec("UPDATE background_jobs SET run_at=now() WHERE status='pending'");
  }
  await enqueue(db,'email','recover',{template:'due',accountId:'qa'});
  await assert.rejects(db.transaction(async tx=>{
    await tx.exec("SELECT * FROM background_jobs WHERE status='pending' FOR UPDATE");
    throw Error('shutdown');
  }),/shutdown/);
  assert.equal((await runOne(db,tasks)).status,'done');
});

test('production route boundary ignores even valid development cookies',async t=>{
  const ctx=await start(t);
  const cookie=(await ctx.raw('admin','/dev/session',{id:'operator'})).headers.get('set-cookie');
  const runtime={mode:'production',hosted:true,origin:'https://stampy.invalid',mapKey:''};
  const app=createAppServer(ctx.db,{mode:'production',runtime});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>app.close());
  const send=(path,method='GET',origin=runtime.origin)=>new Promise((resolve,reject)=>{
    http.request({hostname:'127.0.0.1',port:app.address().port,path,method,headers:{host:'stampy.invalid',cookie,origin}},res=>{
      let body='';res.on('data',d=>body+=d);res.on('end',()=>resolve({status:res.statusCode,body,headers:res.headers}));
    }).on('error',reject).end();
  });
  for(const path of ['/','/rewards','/business','/admin','/my','/experiences']){
    const page=await send(path);
    assert.match(page.body,/<base href="\/">/);
    assert(page.headers['content-security-policy']);
  }
  for(const path of ['/styleguide','/campaign-ops','/api/v1/dev/identities','/server/db.mjs','/.env'])assert.equal((await send(path)).status,404);
  assert.equal((await send('/api/v1/dev/session','POST')).status,404);
  assert.equal((await send('/api/v1/me')).status,401);
  assert.equal((await send('/api/v1/services/inquiries','POST')).status,401);
  assert.equal((await send('/api/v1/health','GET','https://outside.invalid')).status,403);
  assert.deepEqual(JSON.parse((await send('/api/v1/campaigns')).body).data,[]);
});

test('hosted binding excludes seeds, inactive draft products and environment reuse',async t=>{
  const db=await isolated(t);
  await migrate(db,{mode:'staging'});
  await assert.rejects(migrate(db,{mode:'production'}),/mismatch/);
  await assert.rejects(migrate(db,{mode:'test'}),/mismatch/);
  assert.equal((await db.query('SELECT * FROM service_products WHERE active')).rows.length,0);
  for(const name of ['accounts','campaigns','reward_items','dev_sessions'])assert.equal((await db.query('SELECT * FROM '+name)).rows.length,0);
});
