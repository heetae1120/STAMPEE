import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile,readdir} from 'node:fs/promises';
import {postgres} from '../server/postgres.mjs';
import {inspectRuntime} from '../scripts/kr9-deploy.mjs';
import {migrate,verifyMigrationHistory} from '../server/db.mjs';
import {recordFailure} from '../server/operation-health.mjs';
import {checkIsolation} from '../server/auth/isolation.mjs';
import {random,security} from '../server/auth/security.mjs';
import {loadAdminAccess} from '../server/admin-permissions.mjs';
import {campaignList} from '../server/business-campaigns.mjs';
import {ticket,download} from '../server/compliance/evidence.mjs';
import {evidenceStorage} from '../server/storage.mjs';

// Never use an operator's DB URL, backup file, Docker daemon on another machine,
// or an externally published port. The only dump is an in-memory test buffer.
const container='stampy-kr9-'+randomUUID(),password=randomUUID();
const docker=(args,input)=>execFileSync('docker',args,{input,timeout:60000,maxBuffer:16e6,
  env:{...process.env,POSTGRES_PASSWORD:password}});
const exec=(args,input)=>docker(['exec','-i',container,...args],input);
const grants=(await readFile('scripts/identity-grants.sql','utf8')).replace(/^BEGIN;|^COMMIT;/gm,'');
const files=(await readdir('server/migrations')).filter(f=>/^\d+_.*\.sql$/.test(f)).sort();
const stage={mode:'staging'},check={...stage,checkOnly:true};
const through=n=>({...stage,through:files[n-1]});
let port,started=false;
after(()=>{if(started)docker(['stop','-t','2',container])});
before(()=>{
  const host=process.env.DOCKER_HOST||docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']).toString();
  assert.match(host,/^(unix|npipe):\/\//);
  docker(['run','--pull=never','--rm','-d','--name',container,'--tmpfs','/var/lib/postgresql/data:rw,size=512m',
    '-p','127.0.0.1::5432','-e','POSTGRES_PASSWORD','postgres:17-bookworm']);
  started=true;
  exec(['sh','-c','until pg_isready -h 127.0.0.1 -q -U postgres; do sleep 1; done']);
  port=docker(['port',container,'5432/tcp']).toString().trim();
  assert.match(port,/^127\.0\.0\.1:\d+$/);
  exec(['psql','-U','postgres','-v','ON_ERROR_STOP=1','-c',
    'CREATE ROLE stampy_runtime; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role']);
});
async function database(t,name,dump){
  exec(['createdb','-U','postgres',name]);
  if(dump)exec(['pg_restore','-U','postgres','--single-transaction','--exit-on-error','-d',name],dump);
  const url=new URL('postgresql://postgres@'+port+'/'+name);
  url.password=password;
  const db=postgres({url:url.href,max:4,ssl:'disable'},'stampy');
  t.after(()=>db.close());
  if(!dump)await db.exec('CREATE SCHEMA stampy');
  return db;
}
const runtime=(db,run)=>db.transaction(async tx=>{
  await tx.exec('SET LOCAL ROLE stampy_runtime');
  return run(tx);
});
const versions=async db=>(await db.query('SELECT name FROM schema_migrations ORDER BY name')).rows.map(r=>r.name);

test('KR9 · PostgreSQL 17 신규 001~036 및 전체 이력, 잘못된 환경·릴리스 기동 거부',async t=>{
  const db=await database(t,'clean');
  assert.match((await db.query('SHOW server_version')).rows[0].server_version,/^17\./);
  assert.deepEqual(files.slice(33,36),['034_profile_revisions.sql','035_reward_delivery.sql','036_free_recruitment.sql']);
  await migrate(db,through(36));
  assert.deepEqual(await versions(db),files.slice(0,36));
  await db.exec(grants);
  await runtime(db,checkIsolation);
  // Only an ADMIN-only record created by the managed service may remain.
  // Plain grantees are rejected even if their SET and INHERIT are disabled.
  for(const grant of [
    'GRANT stampy_runtime TO authenticated',
    'GRANT authenticated TO stampy_runtime',
    'GRANT stampy_runtime TO authenticated WITH ADMIN TRUE, INHERIT FALSE, SET FALSE'
  ])await assert.rejects(db.transaction(async tx=>{
    await tx.exec(grant);
    await tx.exec('SET LOCAL ROLE stampy_runtime');
    await checkIsolation(tx);
  }),/grants and RLS/);
  await assert.rejects(migrate(db,check),/Pending migration: 037/);
  await migrate(db,stage);
  await migrate(db,check);
  assert.deepEqual(await versions(db),files);
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,0);
  await assert.rejects(migrate(db,{mode:'production',checkOnly:true}),/environment mismatch/);
  for(const [mutation,error] of [
    ["INSERT INTO schema_migrations(name,checksum) VALUES('999_future.sql','future')",/Unexpected migration/],
    ["UPDATE schema_migrations SET checksum='wrong' WHERE name LIKE '036_%'",/Migration checksum changed/]
  ])await assert.rejects(db.transaction(async tx=>{
    await tx.exec(mutation);
    await verifyMigrationHistory(tx);
  }),error);
  // The review must reject a stale grant script even with valid checksums.
  await assert.rejects(runtime(db,checkIsolation),/grants and RLS/);
  await db.exec(grants);
  for(const permission of ['INSERT','UPDATE']){
    await assert.rejects(db.transaction(async tx=>{
      await tx.exec('REVOKE '+permission+' ON operation_failures FROM stampy_runtime');
      await tx.exec('SET LOCAL ROLE stampy_runtime');
      await checkIsolation(tx);
    }),/grants and RLS/);
  }
  await runtime(db,checkIsolation);
  const beta={...stage,hosted:true,privateBeta:true};
  const target={transaction:run=>runtime(db,run)};
  assert.equal(await inspectRuntime(target,beta),'NOT_RUN');
  assert.equal(await inspectRuntime(target,beta,true),'missing');
  await db.exec("INSERT INTO worker_pulse VALUES('main',now())");
  assert.equal(await inspectRuntime(target,beta,true),'fresh');
  await db.exec("UPDATE worker_pulse SET seen_at=now()-interval '2 minutes'");
  assert.equal(await inspectRuntime(target,beta,true),'stale');
  await runtime(db,async tx=>{
    await recordFailure(tx,'staging',{scope:'web',category:'internal'});
    await recordFailure(tx,'staging',{scope:'web',category:'internal'});
    assert.equal((await tx.query('SELECT sum(attempts)::int n FROM operation_failures')).rows[0].n,2);
  });
});

// Inject faults only into the isolated connection, *after* the real ALTER TABLE
// and before COMMIT. No local or historical SQL file is modified.
function fault(db,sql){
  return {transaction:run=>db.transaction(tx=>run({...tx,exec:async statement=>{
    await tx.exec(statement);
    if(statement.startsWith('CREATE TABLE IF NOT EXISTS schema_migrations'))return;
    await tx.exec(sql);
  }}))};
}
test('KR9 · 이관 중 SQL 오류와 연결 강제 종료 시 원자적 복구, 동시 재시도 한 번만 적용',async t=>{
  const db=await database(t,'interrupted');
  await migrate(db,through(34));
  await assert.rejects(migrate(fault(db,'SELECT 1/0'),through(35)),{code:'22012'});
  assert.deepEqual(await versions(db),files.slice(0,34));
  await assert.rejects(db.query('SELECT item_version FROM reward_redemptions'),{code:'42703'});
  await migrate(db,through(35));
  await assert.rejects(migrate(fault(db,'SELECT pg_terminate_backend(pg_backend_pid())'),through(36)),
    error=>error.code==='57P01'||error.message==='Connection terminated unexpectedly');
  assert.deepEqual(await versions(db),files.slice(0,35));
  await assert.rejects(db.query('SELECT free_recruitment FROM campaigns'),{code:'42703'});
  await Promise.all([migrate(db,stage),migrate(db,stage)]);
  assert.deepEqual(await versions(db),files);
  await migrate(db,check);
});

const fixture=`
  INSERT INTO accounts(id,nickname) VALUES ('admin','관리자'),('reader','체험단'),('owner','브랜드'),('other','타사');
  INSERT INTO account_roles VALUES ('admin','admin'),('reader','reviewer'),('owner','business'),('other','business');
  INSERT INTO members(account_id,role,social_verified_at,status)
    VALUES ('owner','business',now(),'ACTIVE'),('reader','reviewer',now(),'ACTIVE');
  INSERT INTO members(account_id,role,email,status)
    VALUES ('admin','admin','ops@stampy.test','ACTIVE'),('other','business','other@stampy.test','ACTIVE');
  INSERT INTO admin_role_assignments(account_id,role_id) VALUES ('admin','SUPER_ADMIN');
  INSERT INTO social_identities(provider,subject,account_id)
    VALUES ('kakao','trial:owner','owner'),('kakao','trial:reader','reader');
  INSERT INTO organizations VALUES ('studio','연습실'),('elsewhere','다른 조직');
  INSERT INTO memberships VALUES ('owner','studio'),('other','elsewhere');
  INSERT INTO organization_checks(organization_id,owner_id,state)
    VALUES ('studio','owner','verified'),('elsewhere','other','verified');
  INSERT INTO trial_pairs(business_id,reviewer_id) VALUES('owner','reader');
  INSERT INTO trial_campaigns(business_id,organization_id,title,place,benefit,mission,channel,capacity,deadline)
    VALUES ('owner','studio','가상 공고','가상 매장','초대','후기','blog',1,'2030-03-03');
  INSERT INTO trial_applications(campaign_id,business_id,reviewer_id,message)
    SELECT id,'owner','reader','신청' FROM trial_campaigns;
  INSERT INTO sticker_defs VALUES ('paper');
  INSERT INTO campaigns(id,slug,organization_id,title,kind,category,quota,stamps,sticker_id,channels,
    recruit_start,recruit_end,announce_at,experience_start,experience_end,review_due,details,state,published_at)
    VALUES (gen_random_uuid(),'previous','studio','기존 유료 공고','editorial','cafe',2,3,'paper',ARRAY['blog'],
    '2030-01-01','2030-01-02','2030-01-03','2030-01-04','2030-01-05','2030-01-06','{}','open',now());
  INSERT INTO applications(id,campaign_id,reviewer_id,channel,channel_url,message,plan,availability)
    SELECT gen_random_uuid(),id,'reader','blog','https://example.test','신청','계획','주말' FROM campaigns;
  INSERT INTO commerce_quotes(organization_id,buyer,campaign_id,snapshot,created_at,expires_at)
    SELECT 'studio','owner',id,'{"total":49000}',now(),now()+interval '1 hour' FROM campaigns;
  INSERT INTO sale_orders(number,quote_id,organization_id,buyer,campaign_id,mode,total,state,created_at,expires_at,accepted_at)
    SELECT 'test-kr9',id,'studio','owner',campaign_id,'TEST',49000,'paid',now(),expires_at,now() FROM commerce_quotes;
  INSERT INTO sale_payments(order_id,state,approved_at,approved_amount)
    SELECT id,'approved',now(),total FROM sale_orders;
  INSERT INTO sale_rights(order_id,campaign_id,organization_id,source,state,issued_at,consumed_at)
    SELECT id,campaign_id,'studio','TEST','consumed',now(),now() FROM sale_orders;
  INSERT INTO stamp_wallets(account_id) VALUES ('reader');
  INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES (gen_random_uuid(),'reader',7,'지급'),(gen_random_uuid(),'reader',-3,'교환');
  INSERT INTO reward_items(id,name,cost,stock) VALUES ('tea','홍차',3,0);
  INSERT INTO reward_redemptions(id,account_id,item_id,item_name,cost,idempotency_key,debit_entry_id)
    SELECT gen_random_uuid(),'reader','tea','홍차',3,'kr9-redeem',id FROM stamp_ledger WHERE amount=-3;
  INSERT INTO reward_stock_movements(item_id,delta,kind,reason) VALUES ('tea',1,'adjustment','입고');
  INSERT INTO reward_stock_movements(item_id,delta,kind,reason,redemption_id)
    SELECT 'tea',-1,'redemption','교환',id FROM reward_redemptions;
`;

// Compare all populated records, keeping JSON as text so timestamps and large
// integers remain exact. Check the new columns separately on the upgraded DB.
async function records(db,legacy=false){
  const tables=(await db.query("SELECT tablename FROM pg_tables WHERE schemaname='stampy' ORDER BY 1")).rows;
  const snapshot={};
  for(const {tablename} of tables){
    if(legacy&&tablename==='schema_migrations')continue;
    assert.match(tablename,/^[a-z_]+$/);
    const omit=legacy?({campaigns:"-'free_recruitment'-'free_review_version'",reward_redemptions:"-'item_version'"})[tablename]??'':'';
    const {rows}=await db.query('SELECT (to_jsonb(t)'+omit+')::text AS row FROM '+tablename+' t ORDER BY 1');
    if(rows.length)snapshot[tablename]=rows.map(r=>r.row);
  }
  return snapshot;
}
test('KR9 · 034→035→036→037→038→039 기존 유료 공고·신청·주문·보상과 회원·관리자·카카오 이력 보존, 별도 DB 복원',async t=>{
  const db=await database(t,'existing');
  await migrate(db,through(34));
  await db.exec(fixture);
  const before=await records(db,true),admin=await loadAdminAccess(db,'admin');
  assert.equal(admin.permissions.length,54);
  for(const n of [35,36,37]){
    await assert.rejects(migrate(db,check),new RegExp('Pending migration: '+files[n-1]));
    await migrate(db,through(n));
    assert.deepEqual(await versions(db),files.slice(0,n));
    assert.deepEqual(await records(db,true),before);
  }
  assert.deepEqual((await db.query('SELECT item_version FROM reward_redemptions')).rows,[{item_version:null}]);
  assert.deepEqual((await db.query('SELECT free_recruitment,free_review_version FROM campaigns')).rows,
    [{free_recruitment:false,free_review_version:null}]);
  await assert.rejects(migrate(db,check),/Pending migration: 038/);
  await migrate(db,through(38));
  const snapshot38=await records(db,true);
  await assert.rejects(migrate(db,check),/Pending migration: 039/);
  await migrate(db,stage);
  assert.deepEqual(await records(db,true),snapshot38);
  const updated=await records(db,true);
  assert.deepEqual((await db.query("SELECT account_id,signup_channel FROM members ORDER BY 1")).rows.map(x=>[x.account_id,x.signup_channel]),
    [['admin','email'],['other','email'],['owner','owner_trial'],['reader','owner_trial']]);
  updated.members=(await db.query("SELECT (to_jsonb(m)-'signup_channel')::text AS row FROM members m ORDER BY 1")).rows.map(m=>m.row);
  assert.deepEqual(updated,before);
  await db.exec(grants);
  await runtime(db,checkIsolation);
  const original=await records(db);
  const dump=exec(['pg_dump','-U','postgres','-Fc','-n','stampy','existing']);
  const restored=await database(t,'restored',dump);
  await migrate(restored,check);
  assert.deepEqual(await records(restored),original);
  assert.deepEqual(await loadAdminAccess(restored,'admin'),admin);
  await runtime(restored,checkIsolation);
  await restored.exec("UPDATE members SET notifications=false WHERE account_id='owner'");
  assert.deepEqual(await records(db),original);
});

test('KR9 · 역할별 RLS, 신청자 조직 분리, 비공개 증빙 티켓과 암호문 복원',async t=>{
  const db=await database(t,'restricted');
  await migrate(db,stage);
  await db.exec(fixture);
  await db.exec(grants);
  await runtime(db,checkIsolation);
  for(const role of ['anon','authenticated','service_role']){
    for(const table of ['members','private_evidence','applications','sale_orders','operation_failures']){
      await assert.rejects(db.transaction(async tx=>{
        await tx.exec('SET LOCAL ROLE '+role);
        await tx.query('SELECT 1 FROM stampy.'+table);
      }),{code:'42501'});
    }
  }
  await assert.rejects(runtime(db,tx=>tx.exec("DELETE FROM members WHERE account_id='admin'")),{code:'42501'});
  // Simulate a mistaken read grant. RLS still hides every member from the
  // browser role. Always roll back this transaction, even on assertion failure.
  const undo=Error('revert temporary grant');
  await assert.rejects(db.transaction(async tx=>{
    await tx.exec('GRANT USAGE ON SCHEMA stampy TO authenticated; GRANT SELECT ON members TO authenticated');
    await tx.exec('SET LOCAL ROLE authenticated');
    assert.equal((await tx.query('SELECT * FROM stampy.members')).rowCount,0);
    throw undo;
  }),e=>e===undo);
  await runtime(db,checkIsolation);
  const owner={role:'business',id:'owner',organization_id:'studio',verification:'verified'};
  const other={...owner,id:'other',organization_id:'elsewhere'};
  const list=actor=>runtime(db,tx=>campaignList(tx,actor,new URLSearchParams(),new Date().toISOString()));
  assert.equal((await list(owner)).campaigns[0].applicants,1);
  assert.deepEqual((await list(other)).campaigns,[]);

  // Encrypt synthetic bytes with the server vault. Only the storage transport
  // is simulated. No managed Supabase project or credentials are used.
  const project='https://kr9-local.supabase.co';
  const config={mode:'staging',hosted:true,privateBeta:true,selected:{STORAGE:'supabase'},target:{project}};
  const env={SUPABASE_URL:project,SUPABASE_SERVER_SECRET_KEY:'sb_'+random(),EVIDENCE_STORAGE_APPROVED:'true',
    SESSION_SECRET:random(),ENCRYPTION_KEY:random()};
  const vault=security(config,env);
  const id=randomUUID(),key=randomUUID(),bytes=Buffer.from('synthetic evidence');
  let cipher,reads=0;
  const objects=evidenceStorage(config,env,undefined,async(url,options)=>{
    if(url.endsWith('/bucket/stampy-private'))return Response.json({id:'stampy-private',name:'stampy-private',public:false});
    assert.equal(url,project+'/storage/v1/object/stampy-private/evidence/'+key);
    if(options.method==='POST'){
      cipher=Buffer.from(options.body);
      return new Response();
    }
    assert.equal(options.method,'GET');
    reads++;
    return new Response(cipher);
  });
  await objects.put(Buffer.from(vault.encrypt('file:'+id,bytes),'base64'),key);
  assert(!cipher.equals(bytes));
  await db.query(`INSERT INTO private_evidence(id,organization_id,created_by,object_key,purpose,size_bytes)
    VALUES($1,'studio','owner',$2,'certificate',$3)`,[id,key,bytes.length]);
  const backup=exec(['pg_dump','-U','postgres','-Fc','-n','stampy','restricted']);
  const restored=await database(t,'vault_recovery',backup);
  await runtime(restored,checkIsolation);
  const access=(actor,action,b={})=>runtime(restored,tx=>{
    Object.assign(tx,{requestId:randomUUID(),vault:{...vault,objects},member:{owner:true}});
    return action({tx,actor,m:[null,id],b});
  });
  await assert.rejects(access(other,ticket),{code:'NOT_FOUND'});
  await assert.rejects(access({id:'reader',role:'reviewer'},ticket),{code:'FORBIDDEN'});
  const grant=await access(owner,ticket);
  await assert.rejects(access(other,download,grant),{code:'NOT_FOUND'});
  assert.equal(reads,0);
  assert((await access(owner,download,grant)).body.equals(bytes));
  await assert.rejects(access(owner,download,grant),{code:'FORBIDDEN'});
  assert.equal(reads,1);
  assert.equal((await restored.query("SELECT 1 FROM sensitive_access WHERE purpose='evidence.download'")).rowCount,1);
});

import {createServer,connect as tcpConnect} from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {workerPulse} from '../server/worker-safety.mjs';
import {createAppServer} from '../server/http.mjs';

test('KR9 · PostgreSQL 연결 단절, 웹 503, 작업자 재연결과 중지 후 재기동',async t=>{
  const name='stampy_test_outage',host='127.0.0.1';
  const observer=await database(t,name);
  await migrate(observer,{mode:'test'});
  // All test clients share a single disposable loopback link. The observer
  // stays directly connected so we can distinguish a worker stall from data loss.
  const clients=new Set();
  const link=createServer(client=>{
    const target=tcpConnect(Number(port.split(':')[1]),host);
    clients.add(client);
    client.on('close',()=>{clients.delete(client);target.destroy()});
    target.on('close',()=>client.destroy());
    for(const stream of [client,target])stream.on('error',()=>stream.destroy());
    client.pipe(target).pipe(client);
  });
  async function listen(p=0){
    link.listen(p,host);
    await once(link,'listening');
    return link.address().port;
  }
  async function disconnect(){
    if(!link.listening)return;
    const closed=once(link,'close');
    link.close();
    for(const client of clients)client.destroy();
    await closed;
  }
  const localPort=await listen();
  const url=new URL('postgresql://postgres@'+host+':'+localPort+'/'+name);
  url.password=password;
  const db=postgres({url:url.href,ssl:'disable',max:2},'stampy');
  const web=createAppServer(db,{mode:'test'});
  const workers=[];
  t.after(async()=>{
    for(const p of workers)if(p.exitCode===null&&!p.signalCode)p.kill('SIGKILL');
    web.closeAllConnections();web.close();
    await db.close();await disconnect();
  });
  web.listen(0,host);
  await once(web,'listening');
  const health=()=>fetch('http://'+host+':'+web.address().port+'/api/v1/health',{signal:AbortSignal.timeout(7000)});
  const start=()=>{
    const p=spawn(process.execPath,['server/worker.mjs'],{env:{APP_ENV:'test',DATABASE_URL:url.href,
      DATABASE_SCHEMA:'stampy',PAYMENT_MODE:'OFF',PAYMENT_ENABLED:'false',PAYMENT_PROVIDER:'disabled',
      FREE_RECRUITMENT_ENABLED:'true',AUTH_PROVIDER:'supabase',EMAIL_PROVIDER:'outbox',STORAGE_PROVIDER:'local',
      SUPABASE_AUTH_URL:'http://127.0.0.1:59999',SUPABASE_SERVER_SECRET_KEY:randomUUID(),SUPABASE_PUBLISHABLE_KEY:randomUUID()},
      stdio:['ignore','ignore','pipe']});
    workers.push(p);
    let interrupted=false;
    p.stderr.on('data',b=>{if(b.toString().includes('worker_database_unavailable'))interrupted=true});
    return {p,offline:()=>interrupted};
  };
  async function until(condition){
    for(let i=0;i<160;i++){if(await condition())return;await wait(125)}
    assert.fail('Worker did not reach expected state');
  }
  const fresh=async()=>(await workerPulse(observer)).state==='fresh';
  const first=start();
  await until(fresh);
  assert.equal((await health()).status,200);
  await disconnect();
  const unavailable=await health();
  assert.equal(unavailable.status,503);
  const response=await unavailable.text();
  assert(!response.includes(password)&&!response.includes(host));
  await until(first.offline);
  await listen(localPort);
  await until(async()=>(await observer.query("SELECT 1 FROM operation_failures WHERE scope='worker' AND category='unavailable'")).rowCount===1);
  assert.equal(first.p.exitCode,null);
  assert.equal((await health()).status,200);
  // Pause a due reservation after its audit entry, before the state change.
  // Kill the actual process in that transaction. An expired reservation must
  // close exactly once after restart without ever opening for applications.
  await observer.exec(`INSERT INTO sticker_defs VALUES ('paper');
    INSERT INTO organizations VALUES ('studio','연습실');
    INSERT INTO campaigns(id,slug,organization_id,title,kind,category,quota,stamps,sticker_id,channels,
      recruit_start,recruit_end,announce_at,experience_start,experience_end,review_due,details,state,published_at,free_recruitment)
      VALUES(gen_random_uuid(),'missed','studio','예약','editorial','cafe',2,3,'paper',ARRAY['blog'],
        now()-interval '2 days',now()-interval '1 day',now(),now()+interval '1 day',
        now()+interval '2 days',now()+interval '3 days','{}','scheduled',now()-interval '3 days',true);
    CREATE FUNCTION hold_close() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_sleep(3); RETURN NEW; END $$;
    CREATE TRIGGER hold_close BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION hold_close()`);
  await until(async()=>(await observer.query(`SELECT 1 FROM pg_stat_activity WHERE datname=current_database()
    AND wait_event='PgSleep' AND query LIKE 'UPDATE campaigns SET state=%'`)).rowCount===1);
  const exit=once(first.p,'exit');
  first.p.kill('SIGKILL');await exit;
  await observer.exec('DROP TRIGGER hold_close ON campaigns');
  const status=async()=>(await observer.query(`SELECT state,
    (SELECT count(*)::int FROM audit_events WHERE action='campaign.state') n FROM campaigns`)).rows;
  assert.deepEqual(await status(),[{state:'scheduled',n:0}]);
  // The process is actually stopped. Advance only the persisted heartbeat age.
  await observer.exec("UPDATE worker_pulse SET seen_at=now()-interval '121 seconds'");
  assert.equal((await workerPulse(observer)).state,'stale');
  const second=start();
  await until(fresh);
  assert.equal(second.p.exitCode,null);
  assert.deepEqual(await status(),[{state:'closed',n:1}]);
  assert.equal((await observer.query('SELECT count(*)::int n FROM worker_pulse')).rows[0].n,1);
  assert.equal((await observer.query('SELECT dedupe_key FROM background_jobs GROUP BY dedupe_key HAVING count(*)>1')).rowCount,0);
});
