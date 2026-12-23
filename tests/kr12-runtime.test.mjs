import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {checkPublicRuntime,inspectPublicData,pendingPolicies,operationalIssues} from '../scripts/kr12-runtime.mjs';
import {requirementsFor} from '../server/compliance/decisions.mjs';

test('KR12 · 미승인 웹·작업자는 외부 확인을 시작하지 않는다',async()=>{
  for(const mode of ['check','verify-web','verify-worker','full-web','full-worker']){
    const r=await checkPublicRuntime(mode,{DATABASE_URL:'invalid-secret'});
    assert.equal(r.status,'BLOCKED');
    assert.equal(r.runtime,'NOT_RUN');
    assert(r.issues.includes('PRODUCTION_REVIEW'));
    assert(!JSON.stringify(r).includes('invalid-secret'));
  }
  await assert.rejects(checkPublicRuntime('web',{}),/Invalid public check/);
});

test('KR12 · 초기 확인은 039 이력까지 읽기 전용으로 대조하고 시험 데이터가 있으면 거절한다',async()=>{
  const last='039_business_policy.sql',checks=[];
  let contamination=false;
  const db={transaction:run=>run({
    async exec(sql){assert.match(sql,/^SET /);checks.push(sql)},
    async query(sql,[name]=[]){
      assert.match(sql.trim(),/^SELECT /);
      if(sql.includes('current_database()'))return {rows:[{name:'postgres',mode:'production'}]};
      if(sql.includes('current_schema()'))return {rows:[{ok:true}]};
      if(sql.includes('SELECT checksum FROM schema_migrations')){
        checks.push(name);
        const file=await readFile(new URL('../server/migrations/'+name,import.meta.url));
        return {rows:[{checksum:createHash('sha256').update(file).digest('hex')}]};
      }
      if(sql.includes('owner_trial')&&contamination)return {rowCount:1};
      assert.match(sql,/schema_migrations|owner_trial|private-beta|dev_sessions/);
      return {rows:[],rowCount:0};
    }
  })};
  const c={mode:'production',publicSocial:true,hosted:true};
  assert.deepEqual(await inspectPublicData(db,c,false),{issues:[]});
  assert.match(checks[0],/READ ONLY/);
  assert(checks.includes(last));
  contamination=true;
  await assert.rejects(inspectPublicData(db,c,false),/Separate public social database/);
});

test('KR12 · 공개 문서 8종의 대상·본문·결정 근거와 가입 버전 확인',async()=>{
  const names=['service','privacy','marketing','brand','campaign','verification','sharing','processing'];
  const versions={service:'v1',privacy:'v1',marketing:'v1'};
  const evidence=names.flatMap(policy=>requirementsFor(policy).map(topic=>({
    policy,topic,version:'v1',has_body:true,audience:['brand','verification'].includes(policy)?'business':'all'
  })));
  const fixture=items=>({async query(sql,[name]){
    if(sql.startsWith('WITH active')){
      assert.deepEqual(name,names);
      assert.match(sql,/d.author<>d.actor_id/);
      return {rows:items};
    }
    assert.match(sql,/p.created_by<>p.approved_by/);
    return {rows:[{decisions:Object.fromEntries(requirementsFor(name).map(k=>[k,1]))}]};
  }});
  assert.deepEqual(await pendingPolicies(fixture(evidence),versions),[]);
  const invalid=evidence.filter(r=>r.policy!=='brand'&&!(r.policy==='verification'&&r.topic==='transfer')).map(r=>
    r.policy==='sharing'?{...r,audience:'business'}:r.policy==='processing'?{...r,has_body:false}:r);
  assert.deepEqual(await pendingPolicies(fixture(invalid),{...versions,privacy:'v2'}),
    ['privacy','brand','verification','sharing','processing']);
});

test('KR12 · 접수 중지 상태에서 작업자 지연, 관리자 보안, 거래 승인과 메일 이상을 구별한다',()=>{
  const status={worker:'fresh',ownerMfa:true,binding:true,approvals:{signup:true,payment:false,transactions:false},
    controlsValid:true,failed:0,overdue:0,mailIssues:0,policies:['service','privacy','marketing'].map(policy=>({policy,ready:true}))};
  assert.deepEqual(operationalIssues(status,{issues:0,local:0}),[]);
  const issues=operationalIssues({...status,ownerMfa:false,worker:'stale',approvals:{...status.approvals,payment:true}},{issues:1,local:0});
  assert.deepEqual(issues,['DB_OR_OWNER','FREE_RELEASE','WORKER_PULSE','WORKER_OR_MAIL']);
});
