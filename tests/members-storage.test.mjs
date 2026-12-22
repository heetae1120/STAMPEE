import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {migrate,seed} from '../server/db.mjs';
import {ownProfile,saveProfile} from '../server/reviewer-profile.mjs';
import {journeyTarget,campaignTime} from '../server/journey.mjs';
import {journey,claimRun} from '../scripts/journey.mjs';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('034 · old profile data survives migration and a repeat startup, stale saves roll back',async t=>{
  const db=await PGlite.create('memory://');
  t.after(()=>db.close());
  await migrate(db,{through:'033_trial_campaigns.sql'});
  await seed(db);
  await db.exec(`INSERT INTO reviewer_profiles(account_id,preferences,muted_groups)
      VALUES('rookie','{"bio":"기존 회원"}','{discovery}'),('active','{"region":"기존 지역"}','{}');
    INSERT INTO members(account_id,role,email) VALUES('new-business','business','store@example.test');
    INSERT INTO organization_checks(organization_id,owner_id) VALUES('new-shop','new-business');
    INSERT INTO brand_profiles(organization_id,sealed) VALUES('new-shop','existing-opaque-data')`);
  await migrate(db);
  const actor={id:'rookie',role:'reviewer'};
  const initial=await ownProfile(db,actor);
  assert.equal(initial.bio,'기존 회원');
  assert.deepEqual(initial.muted,['discovery']);
  assert.equal((await db.query('SELECT DISTINCT revision FROM reviewer_profiles')).rows.length,2);
  const readBrand=async()=>(await db.query('SELECT sealed,revision FROM brand_profiles')).rows[0];
  const brand=await readBrand();
  assert.equal(brand.sealed,'existing-opaque-data');
  assert(brand.revision);
  await migrate(db);
  assert.deepEqual(await readBrand(),brand);
  assert.deepEqual(await ownProfile(db,actor),initial);
  const changed=await db.transaction(tx=>saveProfile(tx,actor,{...initial,nickname:'새 이름'}));
  assert.notEqual(changed.revision,initial.revision);
  await assert.rejects(db.transaction(tx=>saveProfile(tx,actor,initial)),{status:409,code:'PROFILE_CHANGED'});
  assert.equal((await ownProfile(db,actor)).nickname,'새 이름');
  assert.equal((await ownProfile(db,{id:'active',role:'reviewer'})).region,'기존 지역');
  await db.exec("INSERT INTO reviewer_profiles(account_id,activity_restricted) VALUES('excellent',true)");
  const pending={id:'excellent',role:'reviewer'};
  await db.transaction(tx=>saveProfile(tx,pending,{...initial,nickname:'새 회원',revision:null}));
  assert.equal((await ownProfile(db,pending)).restricted,true);
  await assert.rejects(db.transaction(tx=>saveProfile(tx,pending,{...initial,revision:null})),{status:409});
});

test('Members · distinct hosts, namespaces and storage, without lab clock or trial flags',async()=>{
  const targets=['members','members-qa-0123456789abcdef','journey','qa-0123456789abcdef'].map(journeyTarget);
  for(const key of ['port','pg','auth','dir','namespace'])assert.equal(new Set(targets.map(t=>t[key])).size,4);
  const real=new Date().toISOString();
  assert.equal(campaignTime(targets[0],real),real);
  for(const flag of ['owner','social','mockCard'])await assert.rejects(journey({members:true,[flag]:true}),/이메일 가입/);
});

test('Members · recover a stopped launcher without taking over a live or invalid run',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'stampy-start-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const local={dir,port:0},file=join(dir,'running');
  const child=spawnSync(process.execPath,['-e','']);
  assert.equal(child.status,0);
  await writeFile(file,String(child.pid));
  await claimRun(local);
  assert.equal(await readFile(file,'utf8'),String(process.pid));
  await assert.rejects(claimRun(local),/이미 실행 중/);
  assert.equal(await readFile(file,'utf8'),String(process.pid));
  await writeFile(file,'unknown');
  await assert.rejects(claimRun(local),/실행 기록/);
  assert.equal(await readFile(file,'utf8'),'unknown');
});
