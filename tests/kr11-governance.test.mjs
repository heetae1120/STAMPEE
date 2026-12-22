import test from 'node:test';
import assert from 'node:assert/strict';
import {lab,signup} from './helpers/identity.mjs';
import {base,review,example,info,inspect} from './helpers/compliance.mjs';
import {approve,directory} from './helpers/commerce.mjs';
import {paymentGateway} from '../server/commerce/gateway.mjs';
import {editPolicy,reviewedPublication} from '../server/compliance/policies.mjs';
import {decidePolicy} from '../server/compliance/decisions.mjs';

const policies='/admin/console/policies',decisions=policies+'/decisions';
const doc={policy:'verification',version:'simulation-1',title:'가상 정보 처리 안내',body:'시험 자료로 수동 심사합니다.',
  reason:'격리 시험',impact:'notice',effective:'2020-01-02'};
const draft={topic:'operator',revision:0,action:'draft',reason:'검토 요청',content:'가상 지원팀에서 처리합니다.',reference:'DOC-101'};
async function setup(t){
 const ctx=await lab(t),ops=await ctx.admin(),editor=signup();
 await ctx.request('ops','/auth/admin-invite',{email:editor.email,role:'CONTENT_MANAGER'});
 const manager=await ctx.admin('editor',editor,false);
 return {...ctx,ops,manager};
}
test('운영 기준 · 초안 경합, 권한, 보완, 승인, 비공개 이력과 관리자 MFA',async t=>{
 const {request:r,raw,member,db}=await setup(t);
 await member('user');
 await r('user',decisions,draft,403);
 await r('editor',decisions,{...draft,reference:'주소'},422);
 const res=await Promise.all([raw('editor',decisions,draft),raw('editor',decisions,draft)]);
 assert.deepEqual(res.map(x=>x.status).sort(),[200,409]);
 await Promise.all(res.map(x=>x.json()));
 const decision={...draft,action:'approve',revision:1};
 await r('editor',decisions,decision,403);
 await r('ops',decisions,{...decision,action:'return',reason:'추가 설명 필요'});
 await r('editor',decisions,{...draft,revision:2,content:'[[조직]]'});
 await r('ops',decisions,{...decision,revision:3},409);
 await r('editor',decisions,{...draft,revision:3});
 await r('ops',decisions,{...decision,revision:4,content:'승인 중 바꿀 수 없는 내용'});
 const {book}=await r('editor',policies);
 assert.equal(book.length,8);
 assert.equal(book[0].history[0].content,draft.content);
 assert.deepEqual(book[0].history.map(x=>x.state),['approved','draft','draft','returned','draft']);
 assert(!JSON.stringify(await r('guest','/policies')).includes(draft.reference));
 await assert.rejects(db.exec('DELETE FROM operating_decisions'));
 await db.exec("UPDATE login_sessions SET mfa_at=now()-interval '12 minutes'");
 await r('ops',decisions,{...draft,revision:5},403);
});

test('문서의 동시 편집, 기준 차수 고정, 승인 뒤 기준 변경과 게시 차단',async t=>{
 const {request:r,raw,db}=await setup(t);
 await r('editor',policies,{...doc,action:'draft'});
 const edit={...doc,action:'draft',revision:1};
 const res=await Promise.all([raw('editor',policies,edit),raw('editor',policies,edit)]);
 assert.deepEqual(res.map(x=>x.status).sort(),[200,409]);
 await Promise.all(res.map(x=>x.json()));
 const decision={policy:doc.policy,version:doc.version,action:'approve',revision:2,bindDecisions:true};
 await r('ops',policies,{...decision,revision:1},409);
 await r('editor',policies,decision,403);
 await r('ops',policies,decision,409);
 const {requirements}= (await r('ops',policies)).policies.find(p=>p.version===doc.version);
 for(const topic of requirements){
   await r('editor',decisions,{...draft,topic});
   await r('ops',decisions,{...draft,topic,revision:1,action:'approve'});
 }
 await r('ops',policies,{...decision,expectedDecisions:{operator:1}},409);
 await r('ops',policies,decision);
 await r('editor',decisions,{...draft,revision:2});
 const publish={...decision,action:'publish',revision:3,bindDecisions:false};
 await r('ops',policies,publish,409);
 await r('ops',decisions,{...draft,revision:3,action:'approve'});
 assert.equal((await r('ops',policies,publish,409)).code,'DECISIONS_CHANGED');
 assert(!(await r('guest','/policies')).history.some(d=>d.version===doc.version));
 await assert.rejects(db.exec('DELETE FROM policy_actions'));
});

test('격리 DB의 운영 승인 규칙 · 작성·승인 분리와 현재 시행 정책 확인',async t=>{
 const {ops,manager,db}=await setup(t);
 const who=id=>({id,role:'admin',permissions:['policy.manage','policy.publish']});
 const run=(id,fn,b)=>db.transaction(tx=>fn({tx:Object.assign(tx,{vault:{},runtime:{hosted:true,mode:'production'},mode:'production'}),actor:who(id),b}));
 const write=(fn,b)=>run(manager.id,fn,b),approve=(fn,b)=>run(ops.id,fn,b);
 const expectedDecisions={operator:2,marketing:2};
 for(const topic of Object.keys(expectedDecisions)){
   await write(decidePolicy,{...draft,topic});
   const next={...draft,topic,revision:1,action:'approve'};
   await assert.rejects(write(decidePolicy,next),{code:'SEPARATION'});
   await approve(decidePolicy,next);
 }
 const d={...doc,policy:'marketing',impact:'optional',expectedDecisions};
 await write(editPolicy,{...d,action:'draft'});
 await assert.rejects(write(editPolicy,{...d,action:'approve',revision:1}),{code:'SEPARATION'});
 await approve(editPolicy,{...d,action:'approve',revision:1});
 await approve(editPolicy,{...d,action:'publish',revision:2});
 assert(await reviewedPublication(db,'marketing',d.version));
 assert(!await reviewedPublication(db,'marketing','test-09b'));
 await assert.rejects(write(editPolicy,{...d,action:'draft',version:'older',effective:'2019-12-31'}),{code:'POLICY_ORDER'});
});

async function verification(t){
 const ctx=await lab(t),{request:r}=ctx;
 const org=(await ctx.member('brand','business')).organization_id;
 await ctx.admin();
 const path=review+org;
 const proof=await r('brand',base+'/files',await example());
 const save=(version,name=info.name,extra={})=>r('brand',base+'/draft',{...info,name,files:[proof.id],version,...extra});
 const submit=(version,policy='test-09b')=>r('brand',base+'/submit',{version,policy,consent:true});
 const move=(action,version,revision=1,status=200)=>r('ops',path+'/decision',{action,version,revision,reason:'합성 자료 확인',certificate:true,authority:true,duplicate:true},status);
 await save(0);await submit(1);await move('start',2);
 return {...ctx,path,save,submit,move,download:()=>inspect(ctx,proof.id),org};
}
test('검수 중 안내 개정 시 재동의, 새 차수 증빙 재열람, 보호 검토와 미제출 원문 격리',async t=>{
 const {request:r,save,submit,move,download,path,db}=await verification(t);
 await download();
 for(const action of ['draft','approve','publish'])await r('ops',policies,{...doc,action});
 assert.equal((await move('approve',3,1,409)).code,'STALE_CONSENT');
 await move('revise',3);
 await save(4);
 await submit(5,doc.version);
 await move('start',6,2);
 await move('approve',7,2,403);
 await download();
 await move('approve',7,2);
 assert.equal((await r('ops',path)).approvals[0].consent_version,doc.version);
 await assert.rejects(db.exec('DELETE FROM verification_approvals'));
 await save(8,'미제출 변경 상호',{recheck:true});
 assert(!(await r('brand','/business/entitlement')).verified);
 const {items}=await r('ops',review+'search',{protection:'on'});
 assert.equal(items[0].name,info.name);
 assert.equal(items[0].revision,2);
 assert(!JSON.stringify(await r('ops',path)).includes('미제출 변경 상호'));
 await move('resolve',9,3);
 assert.equal((await r('ops',review+'search',{protection:'on'})).items.length,0);
});

for(const [operation,result] of [['status','closed'],['status','paused'],['validate','mismatch'],['validate','timeout'],['status','unknown']])
test('최근 조회 결과가 '+result+'이면 수동 승인 차단, 같은 차수 재조회와 복구',async t=>{
 const {db,org,move,download,request:r,path}=await verification(t);
 const inject=state=>db.query(`INSERT INTO verification_lookups(organization_id,revision,provider,operation,result,checked_at)
   VALUES($1,1,'nts',$2,$3,clock_timestamp())`,[org,operation,state]);
 await download();
 await inject(result);
 assert.equal((await move('approve',3,1,409)).code,'LOOKUP_REVIEW');
 assert.equal((await r('ops',path)).state,'under_review');
 await inject(operation==='status'?'active':'match');
 await move('approve',3);
 assert.equal((await r('ops',path)).approvals.length,1);
});

test('공개 후 효력 정지 · 신규 신청과 추가 게시 차단, 기존 신청 보존과 참여자 보호 표시',async t=>{
 const ctx=await verification(t),{request:r,db,runtime,move,download,clock,at,path}=ctx;
 runtime.gateway=paymentGateway(db,runtime,{PAYMENT_ENABLED:'false',PAYMENT_MODE:'OFF'});
 runtime.freeRecruitment=true;
 await download();await move('approve',3);
 ctx.location=await directory(ctx);
 const current=await approve(ctx),next=await approve(ctx);
 await ctx.member('reader');await ctx.member('late');
 clock.now=new Date(at(2));
 const publish=c=>'/business/campaigns/'+c.id+'/publish-free';
 await r('brand',publish(current),{version:current.version});
 const form={channel:'blog',channelUrl:'https://example.test/review',message:'신청',plan:'체험',availability:'주말',agree:true};
 const apply='/campaigns/'+current.id+'/applications';
 const existing=await r('reader',apply,form);
 assert.deepEqual((await r('ops',path)).impact,{campaigns:1,applications:1});
 await move('suspend',4);
 await r('late',apply,form,403);
 await r('brand',publish(next),{version:next.version},403);
 assert.equal((await db.query('SELECT id FROM applications')).rows[0].id,existing.id);
 assert.equal((await r('ops',review+'search',{protection:'on'})).items.length,1);
 for(const table of ['sale_orders','sale_rights','sale_payments'])
   assert.equal((await db.query('SELECT 1 FROM '+table)).rowCount,0);
});

test('동시 승인 요청의 이력과 승인 근거를 한 번만 기록한다',async t=>{
 const ctx=await verification(t),{raw,db,path,download}=ctx;
 await download();
 const action={action:'approve',revision:1,version:3,reason:'합성 자료',certificate:true,authority:true,duplicate:true};
 const responses=await Promise.all([1,2].map(()=>raw('ops',path+'/decision',action)));
 assert.deepEqual(responses.map(x=>x.status).sort(),[200,409]);
 await Promise.all(responses.map(x=>x.json()));
 assert.equal((await db.query('SELECT 1 FROM verification_approvals')).rowCount,1);
 assert.equal((await db.query("SELECT 1 FROM verification_history WHERE action='approve'")).rowCount,1);
});

test('시행 예정 개정은 현행 약관과 재동의를 바꾸지 않는다',async t=>{
 const {admin,member,request:r}=await lab(t);
 await member('user');
 await admin();
 const future={...doc,policy:'reviewer',impact:'reconsent',effective:'2099-01-01'};
 for(const action of ['draft','approve','publish'])await r('ops',policies,{...future,action});
 const visible=await r('guest','/policies');
 assert(!visible.current.some(d=>d.version===future.version));
 assert(visible.history.some(d=>d.version===future.version));
 assert((await r('ops',policies)).policies.find(d=>d.version===future.version).scheduled);
 assert.equal((await r('user','/auth/status')).user.requiredPolicies.length,0);
});

test('모의 폐업 재조회 시 기존 인증은 유지하고 보호 검토를 연다',async t=>{
 const {move,save,submit,download,request:r,path}=await verification(t);
 await move('revise',3);await save(4,'가상 폐업 상점');await submit(5);
 await move('start',6,2);await download();await move('approve',7,2);
 const result=await r('ops',path+'/lookup',{version:8,operation:'status'});
 assert.equal(result.result,'mock_closed');
 const check=await r('ops',path);
 assert(check.review_open);
 assert.equal(check.state,'verified');
});

test('038에서 이월된 정책 초안은 새 문서 화면의 같은 버전으로 덮어쓸 수 없다',async t=>{
 const {db,manager,request:r}=await setup(t);
 await db.query(`INSERT INTO policy_versions(policy,version,title,body,audience,impact,status,effective_on,previous,reason,created_by)
    VALUES('verification',$1,'보존 문서','이전 본문','business','notice','draft','2020-01-02','test-09b','이전 작성',$2)`,[doc.version,manager.id]);
 await r('editor',policies,{...doc,action:'draft',revision:0},409);
 const legacy=(await r('editor',policies)).policies.find(p=>p.version===doc.version);
 assert.equal(legacy.body,'이전 본문');
 assert.equal(legacy.revision,1);
 await r('editor',policies,{...doc,action:'draft',revision:legacy.revision});
 assert.equal((await r('editor',policies)).policies.find(p=>p.version===doc.version).revision,2);
});
