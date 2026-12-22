import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {Webhook} from 'svix';
import {config} from '../server/config.mjs';
import {paymentGateway} from '../server/commerce/gateway.mjs';
import {evidenceStorage} from '../server/storage.mjs';
import {deliverMail,stageMail} from '../server/delivery.mjs';
import {receiveMail} from '../server/auth/receipts.mjs';
import {authMailHealth,invitationIssues} from '../server/beta-readiness.mjs';
import {base,example,info} from './helpers/compliance.mjs';
import {lab,signup,inbox} from './helpers/identity.mjs';
import {isolated} from './helpers/postgres.mjs';

const environment=()=>({
 APP_ENV:'staging',APP_BASE_URL:'https://qa.invalid',DATABASE_SCHEMA:'stampy',
 DATABASE_URL:'postgresql://stampy_runtime@db.qa.supabase.co/postgres',
 AUTH_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',STORAGE_PROVIDER:'supabase',
 SUPABASE_URL:'https://qa.supabase.co',SUPABASE_SERVER_SECRET_KEY:'sb_secret_'+randomUUID(),
 SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+randomUUID(),EVIDENCE_STORAGE_APPROVED:'true',
 RESEND_API_KEY:'re_'+randomUUID(),EMAIL_FROM:'qa@example.test',AUTH_SEND_ENABLED:'true',
 AUTH_TEST_RECIPIENTS:'ops@example.test',PRIVATE_BETA_ENABLED:'true',FREE_RECRUITMENT_ENABLED:'true',
 PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',PAYMENT_ENABLED:'false',PUBLIC_SIGNUP_ENABLED:'false'
});

test('KR9 · private evidence adapter checks the bound project and bucket before IO, never follows redirects',async()=>{
 const e=environment(),c=config(e),key=e.SUPABASE_SERVER_SECRET_KEY,project=e.SUPABASE_URL;
 const id=randomUUID(),bytes=randomBytes(80),bucket={id:'stampy-private',name:'stampy-private',public:false};
 const objectCalls=[];
 let response=()=>Response.json(bucket);
 const transport=async(url,options)=>{
   assert.equal(options.redirect,'error');
   assert(options.signal instanceof AbortSignal);
   assert.equal(options.headers.apikey,key);
   assert(!options.headers.Authorization);
   if(url===project+'/storage/v1/bucket/stampy-private'){
     assert.equal(options.method,'GET');
     return response();
   }
   assert.equal(url,project+'/storage/v1/object/stampy-private/evidence/'+id);
   objectCalls.push(options.method);
   if(options.method==='POST')assert.deepEqual(options.body,bytes);
   return new Response(bytes);
 };
 // No approved live target exists. Only an injected in-process transport is allowed.
 assert.equal(evidenceStorage(c,e).configured,false);
 for(const patch of [{SUPABASE_URL:'https://other.supabase.co'},{EVIDENCE_STORAGE_APPROVED:'false'},
   {SUPABASE_SERVER_SECRET_KEY:e.SUPABASE_PUBLISHABLE_KEY}]){
   assert.equal(evidenceStorage(c,{...e,...patch},undefined,transport).configured,false);
 }
 const store=evidenceStorage(c,e,undefined,transport);
 assert.equal(await store.checkBucket(),true);
 assert.equal(await store.put(bytes,id),id);
 assert.deepEqual(await store.get(id),bytes);
 for(response of [
   ()=>Response.json({...bucket,public:true}),()=>Response.json({...bucket,name:'other'}),
   ()=>Response.json({id:bucket.id,name:bucket.name}),()=>new Response(null,{status:403}),
   ()=>new Response(null,{status:503}),()=>Response.redirect('https://unrelated.invalid/'),
   ()=>{throw Error(key)}
 ]){
   await assert.rejects(store.put(bytes,id),{message:'Storage access denied'});
   await assert.rejects(store.get(id),{message:'Storage access denied'});
 }
 assert.deepEqual(objectCalls,['POST','GET']);
 response=()=>Response.json(bucket);
 assert.deepEqual(await store.get(id),bytes);
 await store.remove(id);
 assert.deepEqual(objectCalls,['POST','GET','GET','DELETE']);
});

test('KR9 · concurrent signed Resend receipts, refusal and timeout give one issue per attempt without leaking data',async t=>{
 const db=await isolated(t),e=environment(),c=config(e);
 const secret='whsec_'+randomBytes(32).toString('base64'),signer=new Webhook(secret);
 const mail=()=>({to:signup().email,template:'verify',link:c.origin+'/confirm#verify='+randomUUID()});
 const accepted=mail(),id=randomUUID();
 const receipt=type=>{
   const date=new Date(),msg=randomUUID();
   const body=Buffer.from(JSON.stringify({type:'email.'+type,data:{email_id:id,to:[accepted.to],diagnostic:accepted.link}}));
   const headers={'svix-id':msg,'svix-timestamp':String(Math.floor(+date/1000)),
     'svix-signature':signer.sign(msg,date,body.toString())};
   return ()=>receiveMail(db,secret,body,headers);
 };
 await stageMail(db,accepted);
 const bounce=receipt('bounced');
 await assert.rejects(bounce(),{code:'MAIL_PENDING'});
 let calls=0;
 const send=()=>deliverMail(db,c,e,accepted,null,async(url,o)=>{
   ++calls;
   assert.equal(o.headers['Idempotency-Key'],accepted.deliveryId);
   return Response.json({id});
 });
 await Promise.all([send(),send()]);
 assert.equal(calls,1);
 await Promise.all([bounce(),bounce(),receipt('bounced')(),receipt('delivered')(),receipt('delivery_delayed')()]);
 assert.deepEqual(await authMailHealth(db),{local:0,accepted:1,delivered:0,issues:1});
 for(const [state,transport] of [
   ['failed',async()=>new Response(null,{status:422})],
   ['unknown',async()=>{throw Error(accepted.to)}]
 ]){
   const m=mail();
   await stageMail(db,m);
   await assert.rejects(deliverMail(db,c,e,m,null,transport),{code:'DELIVERY',status:503});
   assert.equal((await db.query('SELECT state FROM delivery_attempts WHERE id=$1',[m.deliveryId])).rows[0].state,state);
 }
 const stats=await authMailHealth(db);
 assert.deepEqual(stats,{local:0,accepted:1,delivered:0,issues:3});
 assert(invitationIssues({policies:[],authMail:stats}).includes('AUTH_MAIL'));
 const receipts=(await db.query('SELECT * FROM auth_mail_results')).rows;
 assert.equal(receipts.length,3);
 const stored=JSON.stringify([receipts,(await db.query('SELECT * FROM delivery_attempts')).rows]);
 for(const confidential of [accepted.to,accepted.link,secret,e.RESEND_API_KEY,id])assert(!stored.includes(confidential));
});

async function beta(t){
 const ctx=await lab(t),{runtime,db,request:r}=ctx;
 runtime.privateBeta=true;
 runtime.freeRecruitment=true;
 runtime.gateway=paymentGateway(db,runtime,{PAYMENT_ENABLED:'false',PAYMENT_MODE:'OFF'});
 await ctx.admin();
 ctx.invite=async role=>{
   const email=randomUUID()+'@stampy.test';
   const {code}=await r('ops','/admin/console/operations/beta',{role,email,action:'allow'});
   return {...signup(role),email,code};
 };
 return ctx;
}

test('KR9 · invitation verification, resend, reset, session expiration, suspension, restoration and withdrawal',async t=>{
 const {request:r,db,invite}=await beta(t);
 const a=await invite('reviewer');
 await r('reader','/auth/signup',a);
 await r('other','/auth/signup',a,403);
 const original=await inbox(a.email,'verify');
 await r('reader','/auth/resend',a);
 assert.equal((await db.query("SELECT count(*)::int n FROM delivery_attempts WHERE template='verify'")).rows[0].n,1);
 await db.exec("UPDATE auth_links SET issued_at=now()-interval '2 minutes' WHERE purpose='verify'");
 await r('reader','/auth/resend',a);
 const fresh=await inbox(a.email,'verify');
 assert(fresh.token!==original.token);
 await r('reader','/auth/verify',{...a,token:original.token},400);
 await r('reader','/auth/verify',{...a,token:fresh.token});
 await r('reader','/auth/login',a);
 await r('reader','/auth/onboard',{nickname:'초대 회원',region:'서울',categories:['cafe']});
 const {id}=await r('reader','/me');
 await r('second','/auth/login',a);
 assert.equal((await r('second','/me')).id,id);
 await r('reader','/auth/forgot',a);
 const password=randomUUID(),token=(await inbox(a.email,'reset')).token;
 await r('reader','/auth/reset',{email:a.email,password,confirm:password,token});
 for(const session of ['reader','second'])await r(session,'/me',undefined,401);
 await r('reader','/auth/login',a,401);
 const changed={email:a.email,password};
 await r('reader','/auth/login',changed);
 await db.query('UPDATE login_sessions SET expires_at=now() WHERE account_id=$1',[id]);
 await r('reader','/me',undefined,401);
 await r('reader','/auth/login',changed);
 await r('ops','/auth/suspend',{id,reason:'합성 계정 점검'});
 await r('reader','/me',undefined,401);
 await r('ops','/auth/restore',{id,reason:'합성 계정 복구'});
 await r('reader','/me',undefined,401);
 await r('reader','/auth/login',changed);
 assert.equal((await r('reader','/auth/withdraw',{confirm:true,current:password})).status,'WITHDRAWN');
 await r('reader','/me',undefined,401);
 await r('reader','/auth/login',changed,401);
});

test('KR9 · evidence tickets belong to the approved actor, expire, and allow a single concurrent download',async t=>{
 const {member,request:r,raw,db,invite}=await beta(t);
 await member('studio','business',await invite('business'));
 await member('other','business',await invite('business'));
 await member('reader','reviewer',await invite('reviewer'));
 const {id}=await r('studio',base+'/files',await example());
 const path='/evidence/'+id;
 await r('ops',path+'/ticket',{},404);
 await r('studio',base+'/draft',{...info,files:[id],version:0});
 await r('studio',base+'/submit',{version:1,policy:'test-09b',consent:true});
 const grant=await r('ops',path+'/ticket',{});
 await r('other',path+'/download',grant,404);
 await r('reader',path+'/download',grant,403);
 await r('studio',path+'/download',grant,403);
 const responses=await Promise.all([1,2].map(()=>raw('ops',path+'/download',grant)));
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,403]);
 for(const res of responses)assert.equal(res.headers.get('cache-control'),'no-store');
 const expired=await r('ops',path+'/ticket',{});
 await db.exec('UPDATE evidence_tickets SET expires_at=now()');
 await r('ops',path+'/download',expired,403);
 await db.exec("UPDATE login_sessions SET mfa_at=now()-interval '11 minutes' WHERE mfa_at IS NOT NULL");
 await r('ops',path+'/ticket',{},403);
 const audit=(await db.query("SELECT * FROM sensitive_access WHERE purpose='evidence.download' AND outcome='success'")).rows;
 assert.equal(audit.length,1);
 assert(!JSON.stringify(audit).includes(grant.token));
});
