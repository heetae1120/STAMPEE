import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile,rm} from 'node:fs/promises';
import {migrate,verifyMigrationHistory} from '../server/db.mjs';
import {postgres} from '../server/postgres.mjs';
import {checkIsolation} from '../server/auth/isolation.mjs';
import {assertBetaDatabase} from '../server/beta-boundary.mjs';
import {inspectDatabase} from '../scripts/kr-beta-preflight.mjs';

for(const [start,rev] of [
 ['033','8cae410a5575d03267d75569aef80f91878b5c55'],
 // Same migration and DB sources as staging 2455581, also in this branch's history.
 ['034','e50ba7c183db83596d38d197acc7fb7ea0490de8']
])test(start+' → 038 · 카카오 연결·프로필·메일과 원장 보존, 권한 검사 및 분리 복원',async t=>{
 const id=randomUUID(),dir='.stampy-local/kr67/base-'+id;
 const current=start==='034',pending=current?/Pending migration: 035/:/Pending migration: 034/;
 await mkdir(dir,{recursive:true});
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const source=execFileSync('git',['archive',rev,'server/db.mjs','server/migrations','app/data','app/art/palette.ts'],{maxBuffer:1e7});
 execFileSync('tar',['xf','-','-C',dir],{input:source});
 const old=await import('../'+dir+'/server/db.mjs');
 const docker=(args,input,env={})=>execFileSync('docker',args,{input,env:{...process.env,...env},timeout:60000,maxBuffer:1e7});
 const name='stampy-upgrade-'+id;
 const secret=randomUUID();
 docker(['run','--pull=never','--rm','-d','--name',name,'--tmpfs','/var/lib/postgresql/data:rw,size=512m',
   '-p','127.0.0.1::5432','-e','POSTGRES_PASSWORD','postgres:17-bookworm'],undefined,{POSTGRES_PASSWORD:secret});
 const pools=[];
 t.after(async()=>{try{await Promise.all(pools.map(p=>p.close()))}finally{docker(['stop','-t','2',name])}});
 docker(['exec',name,'sh','-c','until pg_isready -h 127.0.0.1 -q -U postgres; do sleep 1; done']);
 const port=docker(['port',name,'5432/tcp']).toString().trim();
 assert.match(port,/^127\.0\.0\.1:\d+$/);
 function connect(database){
   const url=new URL('postgresql://postgres@'+port+'/'+database);
   url.password=secret;
   const p=postgres({url:url.href,max:2,ssl:'disable'},'stampy');
   pools.push(p);return p;
 }
 const db=connect('postgres');
 await db.exec('CREATE SCHEMA stampy; CREATE ROLE stampy_runtime; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role');
 await old.migrate(db,{mode:'staging'});
 const check={mode:'staging',checkOnly:true};
 await old.migrate(db,check);
 await assert.rejects(migrate(db,check),pending);
 await db.exec(`INSERT INTO accounts(id,nickname) VALUES ('r','가상 방문자'),('b','가상 담당자'),('a','가상 관리자');
   INSERT INTO account_roles VALUES ('r','reviewer'),('b','business'),('a','admin');
   INSERT INTO members(account_id,role,social_verified_at,status) VALUES ('r','reviewer',now(),'ACTIVE'),('b','business',now(),'ACTIVE');
   INSERT INTO members(account_id,role,email,status) VALUES ('a','admin','local@stampy.test','ACTIVE');
   INSERT INTO admin_role_assignments(account_id,role_id) VALUES ('a','SUPER_ADMIN');
   INSERT INTO organizations VALUES ('o','가상 조직');
   INSERT INTO memberships VALUES ('b','o');
   INSERT INTO organization_checks(organization_id,owner_id) VALUES('o','b');
   INSERT INTO brand_profiles(organization_id,sealed) VALUES('o','opaque-example');
   INSERT INTO reviewer_profiles(account_id,preferences) VALUES ('r','{"bio":"보존 확인"}');
   INSERT INTO social_identities(provider,subject,account_id) VALUES('kakao','trial:r','r'),('kakao','trial:b','b');
   INSERT INTO trial_pairs(business_id,reviewer_id) VALUES('b','r');
   INSERT INTO stamp_wallets(account_id) VALUES ('r');
   INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES(gen_random_uuid(),'r',3,'이관 확인');
   WITH n AS (INSERT INTO notifications(id,account_id,kind,subject,message)
     VALUES(gen_random_uuid(),'r','reward_requested','훈련','이관 확인') RETURNING id)
     INSERT INTO transaction_mail(notification_id,environment,template,state)
       SELECT id,'staging','reward_requested','sending' FROM n`);
 const grants=await readFile('scripts/identity-grants.sql','utf8');
 const applyGrants=target=>target.exec(grants.replace(/^BEGIN;|^COMMIT;/gm,''));
 await applyGrants(db);
 const snapshot=async p=>Promise.all(['members','admin_role_assignments','memberships','brand_profiles','reviewer_profiles','trial_pairs','social_identities','stamp_wallets','stamp_ledger','notifications','transaction_mail']
   .map(async table=>{
     const omit=table==='members'?"-'signup_channel'":table==='transaction_mail'?"-'retry_blocked'":!current&&table.endsWith('_profiles')?"-'revision'":'';
     return (await p.query('SELECT to_jsonb(t)'+omit+' AS record FROM '+table+' t ORDER BY 1')).rows;
   }));
 const original=await snapshot(db);
 const backup=docker(['exec',name,'pg_dump','-U','postgres','-Fc','-n','stampy','postgres']);
 const runtime={mode:'staging',hosted:true,privateBeta:true,selected:{}};
 const asRuntime=target=>({transaction:run=>target.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE stampy_runtime');
   return run(tx);
 })});
 const reader=asRuntime(db);
 if(current)await assert.rejects(inspectDatabase(reader,runtime),pending);
 await migrate(db,{mode:'staging'});await migrate(db,check);
 await assert.rejects(reader.transaction(checkIsolation),/grants and RLS/);
 await applyGrants(db);
 if(current)await assert.rejects(old.migrate(db,check),/Unexpected migration/);
 else await old.migrate(db,check);
 assert.deepEqual(await snapshot(db),original);
 const checkChannels=async target=>assert.deepEqual((await target.query(
   "SELECT signup_channel FROM members ORDER BY account_id")).rows.map(r=>r.signup_channel),['email','owner_trial','owner_trial']);
 await checkChannels(db);
 const read=()=>db.query('SELECT revision FROM brand_profiles UNION SELECT revision FROM reviewer_profiles');
 assert.equal((await read()).rowCount,2);
 await db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE stampy_runtime');
   await checkIsolation(tx);
   await tx.exec('UPDATE reviewer_profiles SET revision=gen_random_uuid(); UPDATE brand_profiles SET revision=gen_random_uuid()');
 });
 for(const role of ['anon','authenticated','service_role'])await assert.rejects(db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE '+role);await tx.query('SELECT * FROM stampy.members');
 }),{code:'42501'});
 if(current){
   await assertBetaDatabase(db,{...runtime,privateBeta:false});
   await assert.rejects(assertBetaDatabase(db,runtime),/Dedicated invitation database/);
   await assert.rejects(inspectDatabase(reader,runtime),/Dedicated invitation database/);
   for(const extra of ['GRANT UPDATE ON runtime_environment TO stampy_runtime',
       'GRANT TRUNCATE ON schema_migrations TO stampy_runtime',
       'GRANT stampy_runtime TO authenticated',
       'ALTER POLICY server_only ON members USING (false)']){
     await assert.rejects(db.transaction(async tx=>{
       await tx.exec(extra);
       await tx.exec('SET LOCAL ROLE stampy_runtime');
       await checkIsolation(tx);
     }),/grants and RLS/);
   }
   await reader.transaction(tx=>tx.exec("UPDATE members SET notifications=false WHERE account_id='r'"));
   assert.deepEqual((await db.query('SELECT state,retry_blocked FROM transaction_mail')).rows,[{state:'sending',retry_blocked:true}]);
 }
 docker(['exec',name,'createdb','-U','postgres','recovery']);
 docker(['exec','-i',name,'pg_restore','-U','postgres','--exit-on-error','--single-transaction','-d','recovery'],backup);
 const restored=connect('recovery');
 await old.migrate(restored,check);
 assert.deepEqual(await snapshot(restored),original);
 await assert.rejects(migrate(restored,check),pending);
 await migrate(restored,{mode:'staging'});
 await migrate(restored,{mode:'staging'});
 await migrate(restored,check);
 await applyGrants(restored);
 await checkChannels(restored);
 await restored.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE stampy_runtime');await checkIsolation(tx);
 });
 assert.deepEqual(await snapshot(restored),original);
 if(current)await t.test('별도 초대 DB의 읽기 전용 점검과 승인 이력·환경 교차 검사',async()=>{
   docker(['exec',name,'createdb','-U','postgres','invitation']);
   const beta=connect('invitation');
   await beta.exec('CREATE SCHEMA stampy');
   await migrate(beta,{mode:'staging'});
   await applyGrants(beta);
   const observer=asRuntime(beta);
   const status=await inspectDatabase(observer,runtime);
   assert.equal(status.binding,true);
   assert.equal(status.ownerMfa,false);
   assert.equal(status.activeInvites,0);
   const normal={...runtime,privateBeta:false};
   await assertBetaDatabase(beta,normal);
   await beta.exec(`INSERT INTO auth_links(digest,purpose,recipient,extra,expires_at)
      VALUES(gen_random_uuid()::text,'private-beta','local','{}',now()+interval '1 day')`);
   assert.equal((await inspectDatabase(observer,runtime)).activeInvites,1);
   await assert.rejects(assertBetaDatabase(beta,normal),/Private database binding/);
   await beta.exec(`INSERT INTO audit_events(id,action,target,reason)
      VALUES(gen_random_uuid(),'beta.allow','training','가입 허용');
      DELETE FROM auth_links WHERE purpose='private-beta'`);
   await assert.rejects(assertBetaDatabase(beta,normal),/Private database binding/);
   await beta.exec(`INSERT INTO accounts(id,nickname) VALUES('pilot','초대 회원');
     INSERT INTO account_roles VALUES('pilot','reviewer');
     INSERT INTO members(account_id,role,email) VALUES('pilot','reviewer','pilot@stampy.test')`);
   await assert.rejects(inspectDatabase(observer,runtime),/Dedicated invitation database/);
   const admission=role=>beta.query(`INSERT INTO audit_events(id,actor_id,action,target,reason,changes)
     VALUES(gen_random_uuid(),'pilot','beta.signup','training','가입',jsonb_build_object('role',$1::text,'privateBeta',true))`,[role]);
   await admission('business');
   await assert.rejects(inspectDatabase(observer,runtime),/Dedicated invitation database/);
   await admission('reviewer');
   const seen=await inspectDatabase(observer,runtime);
   assert.deepEqual(seen,status);
   assert(!JSON.stringify(seen).includes('pilot'));
   await assert.rejects(beta.transaction(async tx=>{
     await tx.exec("UPDATE schema_migrations SET checksum='invalid' WHERE name LIKE '035_%'");
     await tx.exec('SET LOCAL ROLE stampy_runtime');
     await verifyMigrationHistory(tx);
   }),/Migration checksum changed/);
   assert.deepEqual(await inspectDatabase(observer,runtime),status);
 });
});

import {preflight} from '../scripts/kr-preflight.mjs';
test('Render 소유자 시험의 설정 누락과 충돌을 값 노출 없이 진단한다',()=>{
 const marker=randomUUID();
 const report=preflight({SESSION_SECRET:marker,ENCRYPTION_KEY:marker,PUBLIC_SIGNUP_ENABLED:'true',
    PRIVATE_BETA_ENABLED:'true',TOSS_CLIENT_KEY:marker,ADMIN_INVITE_EMAIL:marker});
 assert.equal(report.result,'BLOCKED');
 for(const key of ['TOSS_CLIENT_KEY','ADMIN_INVITE_EMAIL','PRIVATE_BETA_ENABLED','PUBLIC_SIGNUP_ENABLED'])assert(report.conflicts.includes(key));
 assert(report.missing.includes('DATABASE_URL'));
 assert(!JSON.stringify(report).includes(marker));
});
