import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lab,signup,inbox} from './helpers/identity.mjs';
import {verify} from './helpers/compliance.mjs';
import {approve,directory,shop} from './helpers/commerce.mjs';
import {isolated} from './helpers/postgres.mjs';
import {migrate,seed} from '../server/db.mjs';
import {recruitmentPolicies} from '../server/compliance/policies.mjs';
import {paymentGateway} from '../server/commerce/gateway.mjs';

const root='/business/campaigns/';
const publish=c=>root+c.id+'/publish-free';
const version=c=>({version:c.version});
const apply={channel:'blog',channelUrl:'https://example.test/reader',message:'신청',plan:'리뷰',availability:'주말',agree:true};

async function members(t,invite=false){
 const ctx=await lab(t),{runtime,db,request:r}=ctx;
 runtime.gateway=paymentGateway(db,runtime,{PAYMENT_ENABLED:'false',PAYMENT_MODE:'OFF'});
 assert.equal(runtime.gateway.mode,'OFF');
 runtime.privateBeta=invite;
 runtime.freeRecruitment=true;
 await ctx.admin();
 async function enroll(id,role){
   const b={...signup(role),email:randomUUID()+'@stampy.test'};
   if(invite)b.code=(await r('ops','/admin/console/operations/beta',{email:b.email,role,action:'allow'})).code;
   return ctx.member(id,role,b);
 }
 ctx.brand=await enroll('brand','business');
 await enroll('reader','reviewer');
 await verify(ctx,ctx.brand);
 ctx.location=await directory(ctx);
 return ctx;
}

test('초대 회원 · 주문과 결제를 중지해도 검수된 무료 공고만 한 번 공개하고 신청한다',async t=>{
 const ctx=await members(t,true),{request:r,raw,clock,at,db,runtime}=ctx;
 const draft=await r('brand',root.slice(0,-1),ctx.draft({...ctx.location,free_recruitment:false}));
 assert.equal(draft.free_recruitment,true);
 await r('brand',publish(draft),version(draft),409);
 const c=await approve(ctx),link='/campaigns/'+c.id;
 assert(c.free_recruitment);
 await r('brand',shop+'quote',{campaign:c.id,product:'STARTER'},409);
 await db.exec("UPDATE platform_settings SET value='true' WHERE key IN ('pause.recruitment','pause.orders','pause.payment')");
 clock.now=new Date(at(2));
 await r('brand',publish(c),version(c),503);
 await db.exec("UPDATE platform_settings SET value='false' WHERE key='pause.recruitment'");
 await r('reader',publish(c),version(c),403);
 const results=await Promise.all([1,2].map(()=>raw('brand',publish(c),version(c))));
 assert.deepEqual(results.map(v=>v.status).sort(),[200,409]);
 await r('guest',link,undefined,404);
 assert.equal((await r('reader','/campaigns?state=open'))[0].id,c.id);
 const path=link+'/applications';
 runtime.freeRecruitment=false;
 await r('reader',path,apply,403);
 runtime.freeRecruitment=true;
 await db.exec("UPDATE platform_settings SET value='true' WHERE key='pause.recruitment'");
 await r('reader',path,apply,503);
 await db.exec("UPDATE platform_settings SET value='false' WHERE key='pause.recruitment'");
 const attempts=await Promise.all([1,2].map(()=>raw('reader',path,apply)));
 assert.deepEqual(attempts.map(res=>res.status).sort(),[200,409]);
 const {data:application}=await attempts.find(res=>res.ok).json();
 assert(application.id);
 await r('reader',path,apply,409);
 assert.equal((await db.query('SELECT id FROM applications')).rows[0].id,application.id);
 for(const table of ['commerce_versions','commerce_quotes','sale_orders','sale_rights','sale_payments','sale_events','simulated_pg']){
   assert.equal((await db.query('SELECT count(*)::int n FROM '+table)).rows[0].n,0,table);
 }
});

test('공고별 경로 고정 · 검수 정보 변경, 기한 만료, 예약 중지와 신청 시 재확인',async t=>{
 const ctx=await members(t),{request:r,runtime,db,clock,at}=ctx;
 runtime.freeRecruitment=false;
 const old=await approve(ctx,{free_recruitment:true});
 assert.equal(old.free_recruitment,false);
 runtime.freeRecruitment=true;
 await r('brand',publish(old),version(old),403);
 const c=await approve(ctx),expired=await approve(ctx);
 const venue=value=>db.query('UPDATE venues SET verified=$1 WHERE id=$2',[value,ctx.location.venue_id]);
 await venue(false);
 await r('brand',publish(c),version(c),403);
 await venue(true);
 assert.equal((await r('brand',publish(c),version(c))).state,'scheduled');
 await venue(false);
 clock.now=new Date(at(2));
 const state=async()=>{
   await r('reader','/campaigns');
   return (await db.query('SELECT state FROM campaigns WHERE id=$1',[c.id])).rows[0].state;
 };
 assert.equal(await state(),'scheduled');
 await venue(true);
 await db.exec("UPDATE platform_settings SET value='true' WHERE key='pause.recruitment'");
 assert.equal(await state(),'scheduled');
 await db.exec("UPDATE platform_settings SET value='false' WHERE key='pause.recruitment'");
 assert.equal(await state(),'open');
 await venue(false);
 await r('reader','/campaigns/'+c.id+'/applications',apply,403);
 await venue(true);
 assert.equal(await recruitmentPolicies(db,true),null);
 const policy={policy:'campaign',version:'pilot-v2',title:'새 모집 안내',body:'가상 모집 수칙',reason:'모집 조건 검토',
    impact:'notice',effective:'2020-01-01'};
 for(const action of ['draft','approve','publish']){
   await r('ops','/admin/console/policies',{...policy,action});
 }
 assert.equal((await r('reader','/campaigns/'+c.id+'/applications',apply,403)).code,'RECRUITMENT_RESTRICTED');
 clock.now=new Date(at(7));
 assert.equal(await state(),'closed');
 await r('brand',publish(expired),version(expired),409);
});

test('조직 담당자는 공개할 수 없고 접수 중지 중 기한이 지난 예약은 열리지 않는다',async t=>{
 const ctx=await members(t),{request:r,db,clock,at}=ctx;
 const c=await approve(ctx);
 const colleague=await ctx.member('team','business');
 await r('brand','/auth/team',{email:colleague.email});
 await r('team','/auth/join',{token:(await inbox(colleague.email,'team')).token,nickname:'가상 팀원'});
 await r('team',root+c.id);
 await r('team',publish(c),version(c),403);
 await r('brand',publish(c),version(c));
 await db.exec("UPDATE platform_settings SET value='true' WHERE key='pause.recruitment'");
 clock.now=new Date(at(7));
 assert.equal((await r('reader','/campaigns/'+c.id)).state,'closed');
 await db.exec("UPDATE platform_settings SET value='false' WHERE key='pause.recruitment'");
 await r('reader','/campaigns/'+c.id+'/applications',apply,409);
 const history=await db.query("SELECT changes->>'to' AS state FROM audit_events WHERE campaign_id=$1 AND action='campaign.state'",[c.id]);
 assert(!history.rows.some(row=>row.state==='open'));
});

test('035 → 036 · 기존 모집은 무료로 재분류하지 않는다',async t=>{
 const db=await isolated(t,{mode:'test',through:'035_reward_delivery.sql'});
 await seed(db);
 const id=randomUUID();
 await db.query(`INSERT INTO campaigns(id,slug,organization_id,title,kind,category,quota,stamps,sticker_id,
   channels,recruit_start,recruit_end,announce_at,experience_start,experience_end,review_due,details)
   VALUES($1,'old','active-shop','기존 공고','visit','cafe',1,1,'st-cup',ARRAY['blog'],
   '2030-01-01','2030-01-02','2030-01-03','2030-01-04','2030-01-05','2030-01-06','{}')`,[id]);
 const row=async()=>(await db.query('SELECT * FROM campaigns WHERE id=$1',[id])).rows[0];
 const before=await row();
 await migrate(db);await migrate(db);
 assert.deepEqual(await row(),{...before,free_recruitment:false,free_review_version:null});
});
