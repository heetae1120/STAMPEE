import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {PGlite} from '@electric-sql/pglite';
import {databaseTarget,prepareDatabase} from '../scripts/kr13-database.mjs';

const ref='a'.repeat(20),base={APP_ENV:'production',APP_BASE_URL:'https://stampee.co.kr',
  DATABASE_SCHEMA:'stampy',DATABASE_SSL_MODE:'verify-full',SUPABASE_URL:'https://'+ref+'.supabase.co'};
function uri(role='postgres',pool=false){
  const server=pool?role+'.'+ref+'@aws-0-ap-northeast-2.pooler.supabase.com':role+'@db.'+ref+'.supabase.co';
  const url=new URL('postgresql://'+server+':5432/postgres');
  url.password=randomUUID();
  return url.href;
}
test('KR13 · 앱, 이관 및 검증 권한 분리, 직접 연결과 세션 풀러의 대상 고정',()=>{
  for(const pool of [false,true]){
    const setup={...base,STAMPEE_SETUP_URL:uri('postgres',pool)};
    const runtime={...base,DATABASE_URL:uri('stampy_runtime',pool)};
    assert.equal(databaseTarget('check',ref,setup).ssl,'verify-full');
    assert.equal(databaseTarget('install',ref,{...setup,APPROVE_MIGRATION:'production'}).schema,'stampy');
    assert.equal(databaseTarget('verify',ref,runtime).max,1);
    for(const [action,env] of [['install',setup],['install',{...runtime,APPROVE_MIGRATION:'production'}],
      ['verify',setup],['check',runtime],['check',{...setup,...runtime}],['automatic',setup]]){
      assert.throws(()=>databaseTarget(action,ref,env));
    }
    for(const patch of [{DATABASE_SCHEMA:'public'},{DATABASE_SSL_MODE:'disable'},{APP_ENV:'staging'},
      {APP_BASE_URL:'https://example.org'},{RENDER:'true'},{PUBLIC_SIGNUP_ENABLED:'true'},
      {SUPABASE_URL:'https://wrong.supabase.co'},{STAMPEE_SETUP_URL:uri('stampy_runtime',pool)},
      ...['?sslmode=disable','#fragment','?host=another'].map(s=>({STAMPEE_SETUP_URL:setup.STAMPEE_SETUP_URL+s})),
      ...[[':5432/',':6543/'],[ref,'b'.repeat(20)],['/postgres','/other'],['.supabase.','.other.']].map(
        ([a,b])=>({STAMPEE_SETUP_URL:setup.STAMPEE_SETUP_URL.replace(a,b)}))]){
      assert.throws(()=>databaseTarget('check',ref,{...setup,...patch}));
    }
  }
});

test('KR13 · 명시적 신규 설치 승인 누락 시 접속 전 차단, 비밀 출력 없음',()=>{
  const env={...base,STAMPEE_SETUP_URL:uri()};
  const result=spawnSync(process.execPath,['--no-warnings','scripts/kr13-database.mjs','install',ref],{env,encoding:'utf8'});
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.equal(result.stderr.trim(),'BLOCKED TARGET');
});

test('KR13 · 빈 DB 확인, 실패 시 전체 롤백, 신규 설치·제한 권한 검증과 재설치 차단',async t=>{
  const db=await PGlite.create('memory://');
  t.after(()=>db.close());
  await db.exec('CREATE SCHEMA auth; CREATE TABLE auth.users(id int); CREATE SCHEMA storage; '+
    'CREATE TABLE storage.buckets(id int); CREATE TABLE storage.objects(id int); '+
    'CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role');
  const scoped=setup=>({transaction:run=>db.transaction(async tx=>{await tx.exec(setup);return run(tx)})});
  for(const sql of ['CREATE SCHEMA stampy','CREATE ROLE stampy_runtime','CREATE TABLE public.previous(id int)',
    'CREATE SCHEMA backup; CREATE TABLE backup.previous(id int)',
    'INSERT INTO auth.users VALUES(1)','INSERT INTO storage.buckets VALUES(1)','INSERT INTO storage.objects VALUES(1)']){
    await assert.rejects(prepareDatabase(scoped(sql),'install'),/NOT_EMPTY/);
  }
  assert.equal(await prepareDatabase(db,'check'),'EMPTY_ONLY');
  const failing={transaction:run=>db.transaction(async tx=>{
    const status=await run(tx);
    assert.equal(status,'INSTALLED_LOCKED');
    throw Error('simulate failure before commit');
  })};
  await assert.rejects(prepareDatabase(failing,'install'),/simulate failure/);
  assert.equal(await prepareDatabase(db,'check'),'EMPTY_ONLY');
  assert.equal(await prepareDatabase(db,'install'),'INSTALLED_LOCKED');
  const result=await db.query("SELECT count(*)::int AS n FROM stampy.schema_migrations");
  assert(result.rows[0].n>=39);
  await assert.rejects(prepareDatabase(db,'install'),/NOT_EMPTY/);
  await assert.rejects(prepareDatabase(db,'check'),/NOT_EMPTY/);
  const runtime=scoped('SET LOCAL search_path TO stampy; SET LOCAL ROLE stampy_runtime');
  assert.equal(await prepareDatabase(runtime,'verify'),'RUNTIME_VERIFIED');
  await assert.rejects(prepareDatabase(scoped('SET LOCAL search_path TO stampy'),'verify'),/grants and RLS/);
});
