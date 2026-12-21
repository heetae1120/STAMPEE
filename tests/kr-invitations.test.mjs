import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lab,signup} from './helpers/identity.mjs';
import {example,verify} from './helpers/compliance.mjs';
import {setup,desk,shop,offer,prepare,directory} from './helpers/commerce.mjs';
import {standardCampaign} from './helpers/server.mjs';
import {changeGrant} from '../server/local-beta.mjs';
import {security} from '../server/auth/security.mjs';
import {config} from '../server/config.mjs';

const invite='/admin/console/operations/beta';
const form=role=>({...signup(role),email:randomUUID()+'@stampy.test'});
const issue=(r,{role,email},action='allow')=>r('ops',invite,{role,email,action});
test('초대 전용 · 승인, 철회, 기한, 주소·역할 결합, 한 번만 사용하고 감사에는 비밀값을 남기지 않는다',async t=>{
 const {runtime,request:r,raw,db,admin,member}=await lab(t);
 assert.throws(()=>config({...process.env,PRIVATE_BETA_ENABLED:'true'}));
 await member('prior');await admin();runtime.privateBeta=true;
 await r('prior','/me',undefined,403);
 for(const path of ['/auth/account','/auth/impact']){
   const res=await raw('prior',path);
   assert.equal(res.status,403,path);
   assert.equal(res.headers.get('cache-control'),'no-store');
   const json=await res.json();
   assert.equal(json.error.code,'FORBIDDEN');
   assert(!('data' in json));
 }
 await r('prior','/auth/preferences',{notifications:false,marketing:false},403);
 assert.equal((await r('prior','/auth/status')).user,null);
 await r('prior','/auth/account',undefined,401);
 const b=form('business');
 const {code}=await issue(r,b);
 assert.match(code,/^[a-f0-9]{32}$/);
 await r('x','/auth/signup',{...b,code,role:'reviewer'},403);
 await r('x','/auth/signup',{...b,code,email:form().email},403);
 await issue(r,b,'revoke');
 await r('x','/auth/signup',{...b,code},403);
 const expired=form(),old=await issue(r,expired);
 await db.query("UPDATE auth_links SET expires_at=now() WHERE purpose='private-beta'");
 await r('x','/auth/signup',{...expired,...old},403);
 const user=form(),grant=await issue(r,user);
 await r('x','/auth/signup',user,403);
 await r('x','/auth/signup',{...user,...grant,privacy:false},422);
 const results=await Promise.all(['x','y'].map(id=>raw(id,'/auth/signup',{...user,code:grant.code})));
 assert.deepEqual(results.map(v=>v.status).sort(),[200,403]);
 const audit=JSON.stringify((await db.query("SELECT * FROM audit_events WHERE action LIKE 'beta.%'")).rows);
 assert(!audit.includes(user.email)&&!audit.includes(grant.code));
});

test('초대 베타 · 최고 관리자 1, 브랜드 3, 체험단 20명의 동시 신청부터 재검수와 보고서까지',async t=>{
 const ctx=await lab(t),{request:r,runtime,member,admin,db}=ctx;
 runtime.privateBeta=true;
 await admin();
 async function enroll(id,role='reviewer'){
   const b=form(role);
   const {code}=await issue(r,b);
   return member(id,role,{...b,code});
 }
 const brand=await enroll('brand','business');
 assert.equal((await r('brand','/auth/status')).betaEvidence,true);
 for(const id of ['guest','ops'])assert.equal((await r(id,'/auth/status')).betaEvidence,undefined);
 const other=await enroll('other','business');
 await enroll('third','business');
 await verify(ctx,brand);
 await r('other','/business/reports/'+randomUUID(),undefined,403);
 await verify({...ctx,request:(who,path,body,...rest)=>r(who==='brand'?'other':who,path,
   path.endsWith('/draft')?{...body,number:'0000000029',name:'다른 가상 상점'}:body,...rest)},other);
 ctx.location=await directory(ctx);
 const names=['rookie','active','excellent',...Array.from({length:17},(_,i)=>'reader'+i)];
 let rookie;
 for(const name of names){
   const account=await enroll(name);
   if(name==='rookie')rookie=account;
 }
 console.log('24 verified accounts');
 await r('ops',desk+'samples',{});
 await r('ops',desk+'catalog',{family:'coupon',code:'BETA',version:0,spec:{active:true,method:'percent',
   value:100,maxDiscount:1000000,minimum:0,limit:3,perOrg:1,first:false,free:true}});
 ctx.purchase=async c=>{
   await r('brand',shop+'orders',await offer(ctx,c),422);
   const {o,payment}=await prepare(ctx,c,'BETA');
   assert.equal(o.state,'promotion');assert.equal(payment,null);
 };
 let applications;
 async function request(who,path,body,...rest){
   if(path.endsWith('/applications')){
     if(!applications){
       const root=path.slice(0,-13);
       assert.equal((await r('guest','/campaigns')).length,0);
       await r('guest',root,undefined,404);
       assert.equal((await r('rookie','/campaigns?q=beta&state=open'))[0].id,root.split('/').at(-1));
       assert.equal((await r('rookie',root)).title,'beta');
       applications=await Promise.all(names.map((id,i)=>r(id,path,{...body,channel:i===1?'instagram':'blog',
         channelUrl:'https://blog.example.test/'+id})));
       assert.equal(new Set(applications.map(a=>a.id)).size,20);
       await r('rookie',path,body,409);
     }
     return applications[names.indexOf(who)];
   }
   if(path.endsWith('/selection')){
     await r('brand',path.replace('/manage/','/business/').replace('/selection','/candidates'),{ids:body.ids});
     await r('ops',path,{ids:applications.slice(3).map(a=>a.id),status:'excluded',reason:'정원 검토'});
   }
   return r(who,path,body,...rest);
 }
 const {campaign:c}=await standardCampaign({...ctx,request},{title:'beta',organization_id:brand.organization_id});
 const report='/business/reports/'+c.id;
 await r('ops','/manage/campaigns/'+c.id+'/state',{version:c.version,state:'cancelled',reason:'승인 이력 보존'},409);
 assert.equal((await r('ops','/admin/console/operations')).launch.approvals.signup,false);
 await r('other',report,undefined,404);
 assert.equal((await r('brand',report)).approved,1);
 const {sections}=await r('ops','/admin/console/dashboard');
 assert.deepEqual(sections.members,{total:23,unverified:0,brands:3,reviewers:20});
 assert.equal(sections.campaigns.applications,20);
 assert.equal(sections.campaigns.total,1);
 const sql=async q=>(await db.query(q)).rows[0].n;
 assert.equal(await sql("SELECT count(*)::int n FROM members WHERE status='ACTIVE'"),24);
 assert.equal(await sql("SELECT count(*)::int n FROM sale_rights WHERE state='consumed'"),1);
 assert.equal(await sql("SELECT count(*)::int n FROM sale_payments"),0);
 assert.equal(await sql("SELECT count(*)::int n FROM applications WHERE status='excluded'"),17);
 assert.equal(await sql("SELECT SUM(amount)::int n FROM stamp_ledger"),3);
 await db.query("UPDATE login_sessions SET expires_at=now()-interval '1 second' WHERE account_id=$1",[rookie.id]);
 await r('rookie','/me',undefined,401);
 await r('rookie','/auth/login',{email:rookie.email,password:rookie.password});
 assert.equal((await r('rookie','/me')).id,rookie.id);
 assert.equal((await r('rookie','/auth/status')).betaEvidence,undefined);
});

test('대표 사진 · 형식과 용량, 초안 격리, 수정 및 재모집 시 안전한 JPEG만 보존한다',async t=>{
 const ctx=await setup(t),{request:r}=ctx;
 const path='/business/campaigns',cover=await example(),body=ctx.draft(ctx.location);
 await r('brand',path,{...body,cover:{...cover,data:Buffer.from('<svg/>').toString('base64')}},422);
 await r('brand',path,{...body,cover:{...cover,data:'A'.repeat(2800000)}},413);
 await r('brand',path,{...body,cover,offer:'a'.repeat(65536)},413);
 await r('brand',path,{...body,image:'data:image/jpeg;base64,'+cover.data},422);
 const c=await r('brand',path,{...body,cover});
 const image=c.details.image;
 assert(image.startsWith('data:image/jpeg;base64,')&&image.length<41000);
 const detail=path+'/'+c.id;
 await ctx.member('other','business');
 await r('other',detail,undefined,404);
 const edited=await r('brand',detail,{...body,image,version:c.version},200,'PATCH');
 assert.equal(edited.details.image,image);
 const copy=await r('brand',detail+'/clone',{title:'재모집',recruit_start:ctx.at(50)});
 assert(copy.id!==c.id&&copy.details.image.startsWith('data:image/jpeg;base64,'));
 const stopped=await r('ops','/manage/campaigns/'+copy.id+'/state',{version:copy.version,state:'cancelled',reason:'재모집 철회'});
 assert.equal(stopped.state,'cancelled');
 await r('other','/campaigns/'+copy.id,undefined,404);
});

test('탈퇴한 초대 회원의 세션과 같은 주소의 재초대를 차단한다',async t=>{
 const {request:r,runtime,admin,member}=await lab(t);
 runtime.privateBeta=true;
 await admin();
 const b=form(),{code}=await issue(r,b);
 await member('leaving',b.role,{...b,code});
 assert.equal((await r('leaving','/auth/withdraw',{confirm:true,current:b.password})).status,'WITHDRAWN');
 await r('leaving','/me',undefined,401);
 await r('leaving','/auth/login',{email:b.email,password:b.password},401);
 await r('ops',invite,{role:b.role,email:b.email,action:'allow'},409);
});

test('베타 정책 양식은 관리자 전용이며 저장한 미확정 초안은 덮어쓰거나 승인·공개할 수 없다',async t=>{
 const {request:r,runtime,admin}=await lab(t);
 const path='/admin/console/policies';
 await admin();
 assert.equal((await r('ops',path)).betaDrafts,undefined);
 runtime.privateBeta=true;
 const {betaDrafts}=await r('ops',path);
 assert.deepEqual(betaDrafts.map(d=>d.policy),['service','privacy','marketing']);
 for(const draft of betaDrafts){
   const b={...draft,version:'pilot-v1',reason:'가상 검토',impact:draft.policy==='marketing'?'optional':'notice',
     effective:'2030-01-01',action:'draft',fromBetaTemplate:true};
   await r('ops',path,b);
   assert.equal((await r('ops',path,{...b,body:'대체 시도'},409)).code,'VERSION_CONFLICT');
   for(const action of ['approve','publish'])
     assert.equal((await r('ops',path,{...b,action},409)).code,'POLICY_INCOMPLETE');
 }
 const saved=(await r('ops',path)).policies.filter(p=>p.version==='pilot-v1');
 assert.equal(saved.length,3);
 assert(saved.every(p=>p.status==='draft'&&p.body.includes('[[')&&!p.approved_by));
 const publicDocs=await r('guest','/policies');
 assert(!JSON.stringify(publicDocs).includes('pilot-v1'));
 assert.equal(publicDocs.betaDrafts,undefined);
});

test('인증메일 도착과 지연, 중복 결과, 반송과 발송 실패를 시도 단위로 집계한다',async t=>{
 const {request:r,db,runtime,admin}=await lab(t);
 runtime.privateBeta=true;
 await admin();
 const summary=async()=> (await r('ops','/admin/console/operations')).launch;
 const before=await summary();
 assert.deepEqual(before.authMail,{local:1,accepted:0,delivered:0,issues:0});
 assert(before.invitation.local&&before.invitation.issues.includes('INVITATION_RELEASE'));
 const send=async(state,age,...events)=>{
   const {rows:[{id}]}=await db.query(`INSERT INTO delivery_attempts(template,state,updated_at)
     VALUES('verify',$1,now()-$2::interval) RETURNING id`,[state,age]);
   for(const event of events)await db.query(`INSERT INTO auth_mail_results(event_digest,delivery_id,outcome)
     VALUES(gen_random_uuid()::text,$1,$2) ON CONFLICT DO NOTHING`,[id,event]);
 };
 await send('accepted','2 minutes','delivered','delivered','delivery_delayed');
 await send('accepted','4 minutes','bounced','delivered','complained');
 await send('accepted','12 minutes');
 await send('accepted','1 minute','delivery_delayed');
 await send('accepted','1 minute');
 await send('failed','1 hour');
 await send('unknown','1 hour');
 await send('sending','6 minutes');
 await send('failed','2 days');
 const after=await summary();
 assert.deepEqual(after.authMail,{local:1,accepted:5,delivered:1,issues:6});
 assert(after.invitation.issues.includes('AUTH_MAIL'));
 assert.equal(after.mailIssues,0);
});

test('호스팅 초대는 발급 직전 준비 상태를 검사하고 발송 대상에서 빠진 주소도 철회할 수 있다',async t=>{
 const {db,admin,runtime}=await lab(t);
 const operator=await admin();
 const b={role:'reviewer',action:'allow',email:randomUUID()+'@example.org'};
 const invoke=(action,allowed,check)=>db.transaction(tx=>changeGrant({...tx,
   runtime:{privateBeta:true,hosted:true},vault:security(runtime,process.env),
   betaRecipient:()=>allowed},operator,{...b,action},check));
 await assert.rejects(invoke('allow',true),{code:'BETA_NOT_READY'});
 await assert.rejects(invoke('allow',true,async()=>false),{code:'BETA_NOT_READY'});
 await assert.rejects(invoke('allow',false,async()=>true),{code:'EMAIL'});
 const {code}=await invoke('allow',true,async()=>true);
 assert.equal(code.length,32);
 await invoke('revoke',false,async()=>assert.fail('revoke must be available while paused'));
 assert.equal((await db.query("SELECT 1 FROM auth_links WHERE purpose='private-beta'")).rowCount,0);
});
