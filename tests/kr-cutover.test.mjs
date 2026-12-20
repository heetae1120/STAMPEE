import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile,rm} from 'node:fs/promises';
import {migrate} from '../server/db.mjs';
import {postgres} from '../server/postgres.mjs';
import {checkIsolation} from '../server/auth/isolation.mjs';

test('033 → 034 · 직전 릴리스의 시작 검사, 카카오 연결과 회원 보존, RLS 및 별도 DB 복원',async t=>{
 const id=randomUUID(),dir='.stampy-local/kr67/base-'+id;
 const rev='8cae410a5575d03267d75569aef80f91878b5c55';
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
 await assert.rejects(migrate(db,check),/Pending migration: 034/);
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
   INSERT INTO trial_pairs(business_id,reviewer_id) VALUES('b','r')`);
 const grants=await readFile('scripts/identity-grants.sql','utf8');
 await db.exec(grants.replace(/^BEGIN;|^COMMIT;/gm,''));
 const snapshot=async p=>Promise.all(['members','admin_role_assignments','memberships','brand_profiles','reviewer_profiles','trial_pairs','social_identities']
   .map(async table=>(await p.query("SELECT to_jsonb(t)-'revision' AS record FROM "+table+" t ORDER BY 1")).rows));
 const original=await snapshot(db);
 const backup=docker(['exec',name,'pg_dump','-U','postgres','-Fc','-n','stampy','postgres']);
 await migrate(db,{mode:'staging'});await migrate(db,check);await old.migrate(db,check);
 assert.deepEqual(await snapshot(db),original);
 const read=()=>db.query('SELECT revision FROM brand_profiles UNION SELECT revision FROM reviewer_profiles');
 assert.equal((await read()).rowCount,2);
 await db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE stampy_runtime');
   await checkIsolation(tx);
   await tx.exec('UPDATE reviewer_profiles SET revision=gen_random_uuid(); UPDATE brand_profiles SET revision=gen_random_uuid()');
 });
 await assert.rejects(db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE anon');await tx.query('SELECT * FROM stampy.members');
 }),{code:'42501'});
 docker(['exec',name,'createdb','-U','postgres','recovery']);
 docker(['exec','-i',name,'pg_restore','-U','postgres','--exit-on-error','--single-transaction','-d','recovery'],backup);
 const restored=connect('recovery');
 await old.migrate(restored,check);
 assert.deepEqual(await snapshot(restored),original);
 await assert.rejects(migrate(restored,check),/Pending migration: 034/);
 await migrate(restored,{mode:'staging'});
 assert.deepEqual(await snapshot(restored),original);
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
