import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lab,signup} from './helpers/identity.mjs';
import {failureSeries,recordFailure} from '../server/operation-health.mjs';
import {transientDatabaseError} from '../server/postgres.mjs';

const path='/admin/console/operations';

test('운영 상태 · 실패한 트랜잭션도 유형별 집계, MFA 최고 관리자만 조회',async t=>{
 const {request:r,admin,member,raw,db}=await lab(t);
 await admin();
 const manager=signup();
 await r('ops','/auth/admin-invite',{email:manager.email,role:'OPERATIONS_MANAGER'});
 await admin('manager',manager,false);
 const reader=await member('reader'),brand=await member('brand','business');
 const invalid={...signup(),privacy:false};
 await r('guest','/auth/signup',invalid,422);
 const id=randomUUID();
 for(const [user,url] of [['brand','/business/campaigns/'+id+'/publish-free'],['reader','/campaigns/'+id+'/applications']]){
   const res=await raw(user,url,{version:1});
   assert([403,404,409,422].includes(res.status),String(res.status));
   await res.json();
   await r(user,path,undefined,403);
 }
 assert.equal((await r('manager',path)).health,undefined);
 const {health}=await r('ops',path);
 assert.deepEqual(health.services,{identity:'local',storage:'local',mail:'local'});
 assert.equal(health.verification,0);
 assert.equal(health.pending,(await db.query("SELECT count(*)::int n FROM background_jobs WHERE status='pending'")).rows[0].n);
 assert.deepEqual(health.failures.map(f=>[f.scope,f.category,f.count]).sort(),
   ['application','recruitment','signup'].map(s=>[s,'rejected',1]));
 for(const key of [invalid.email,invalid.password,manager.email,brand.email,reader.email,id])
   assert(!JSON.stringify(health).includes(key));
});

test('운영 상태 · 같은 시각 동시 기록과 24시간 슬롯 교체',async t=>{
 const {request:r,admin,db}=await lab(t);
 await admin();
 const record=()=>recordFailure(db,'test',{scope:'worker',category:'internal'});
 const counts=async()=>(await r('ops',path)).health.failures.filter(f=>f.scope==='worker').map(f=>f.count);
 await Promise.all(Array.from({length:15},record));
 assert.deepEqual(await counts(),[15]);
 await db.exec("UPDATE operation_failures SET hour_start=hour_start-interval '24 hours',last_seen=last_seen-interval '24 hours'");
 assert.deepEqual(await counts(),[]);
 await record();
 assert.deepEqual(await counts(),[1]);
});

test('실패 분류 · 민감한 오류 본문 제외, 잘못된 비밀·권한·스키마 오류는 자동 재시도하지 않는다',()=>{
 assert.equal(failureSeries('GET','/me',403),null);
 assert.deepEqual(failureSeries('POST','/auth/resend',429),{scope:'signup',category:'limited'});
 assert.deepEqual(failureSeries('POST','/business/campaigns',503,'PAUSED'),{scope:'recruitment',category:'paused'});
 assert.deepEqual(failureSeries('GET','/private',500,'opaque'),{scope:'web',category:'internal'});
 for(const code of ['28P01','42501','42P01','23505','40001'])assert(!transientDatabaseError({code}));
 for(const code of ['ECONNRESET','57P01','08006'])assert(transientDatabaseError({code}));
});
