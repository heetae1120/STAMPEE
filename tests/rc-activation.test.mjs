import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {config} from '../server/config.mjs';
import {authorized,approvals} from '../server/activation.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {evidenceStorage} from '../server/storage.mjs';
import {paymentGateway} from '../server/commerce/gateway.mjs';
import {stageMail,deliverMail} from '../server/delivery.mjs';
import {isolated} from './helpers/postgres.mjs';

const e={APP_ENV:'staging',APP_BASE_URL:'https://staging.invalid',DATABASE_URL:'postgres://example.invalid/stage',
 AUTH_PROVIDER:'supabase',STORAGE_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',PAYMENT_PROVIDER:'toss',
 SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_PUBLISHABLE_KEY:randomUUID(),SUPABASE_SERVER_SECRET_KEY:randomUUID(),
 RESEND_API_KEY:randomUUID(),EMAIL_FROM:'test@example.test',AUTH_SEND_ENABLED:'true',EVIDENCE_STORAGE_APPROVED:'true',
 PUBLIC_SIGNUP_ENABLED:'true',TOSS_MID:'lab',TOSS_WEBHOOK_SECRET:randomUUID(),PAYMENT_TEST_APPROVED:'true',PAYMENT_ENABLED:'true',PAYMENT_MODE:'TEST'};
test('release capabilities cannot be activated through flags, synthetic secrets or production mocks',()=>{
 for(const APP_ENV of ['production','staging']){
   const mode=APP_ENV==='production'?'live':'test';
   const env={...e,APP_ENV,TOSS_CLIENT_KEY:mode+'_ck_'+randomUUID(),TOSS_SECRET_KEY:mode+'_sk_'+randomUUID()};
   const c=config(env);
   for(const key of Object.keys(approvals))assert.equal(authorized(c,key),false);
   assert.throws(()=>identityProvider(c,env));
   assert.equal(evidenceStorage(c,env).configured,false);
   assert.throws(()=>evidenceStorage(c,env).get(randomUUID()));
   assert.equal(paymentGateway({native:true},c,env).mode,'OFF');
   for(const key of ['PAYMENT_PROVIDER','AUTH_PROVIDER'])assert.throws(()=>config({...env,[key]:'mock'}));
 }
});
test('static hosted preflight skips all connections and redacts invalid input',()=>{
 for(const [over,expect] of [[{},'EXTERNAL_NOT_PROBED'],[{TOSS_SECRET_KEY:'live_sk_'+randomUUID()},'mismatch'],
   [{APP_BASE_URL:'http://invalid.test'},'HTTPS'],[{GA4_MEASUREMENT_ID:'bad',SESSION_SECRET:randomUUID()},'INDEPENDENT_KEYS_OR_FORMAT']]){
   const env={...e,...over};
   const {stdout,stderr,status}=spawnSync(process.execPath,['scripts/diagnose.mjs'],{encoding:'utf8',env,timeout:30000});
   assert.equal(status,Object.keys(over).length?1:0);
   assert(stdout.includes(expect==='INDEPENDENT_KEYS_OR_FORMAT'?'SESSION_SECRET':expect));
   for(const value of [env.RESEND_API_KEY,env.DATABASE_URL,env.TOSS_WEBHOOK_SECRET,env.TOSS_SECRET_KEY,env.SESSION_SECRET].filter(Boolean))
    assert(!(stdout+stderr).includes(value));
 }
});
test('injected identity outage and private storage put/get/delete, failure, redirect and path restrictions',async()=>{
 const c=config(e),buffer=Buffer.from(randomUUID()),requests=[];
 const idp=identityProvider(c,e,async()=>Response.json({message:'offline'},{status:400}));
 await assert.rejects(idp.create('example@example.test',randomUUID()),{code:'IDENTITY'});
 const storage=evidenceStorage(c,e,undefined,async(url,options)=>{
   assert.equal(options.redirect,'error');assert(url.startsWith(e.SUPABASE_URL+'/storage/v1/object/stampy-private/evidence/'));
   requests.push(options.method);
   return new Response(buffer,{status:options.method==='DELETE'?404:200});
 });
 assert.equal(storage.configured,true);
 const id=await storage.put(buffer);
 assert.deepEqual(await storage.get(id),buffer);await storage.remove(id);
 await assert.rejects(storage.get('../file'));
 await assert.rejects(storage.get('https://unrelated.invalid/'));
 assert.throws(()=>evidenceStorage(c,{...e,SUPABASE_URL:'https://unrelated.invalid'},undefined,async()=>assert.fail('unexpected network')).get(id));
 assert.deepEqual(requests,['POST','GET','DELETE']);
 await assert.rejects(evidenceStorage(c,e,undefined,async()=>new Response(null,{status:503})).put(buffer));
});
test('delivery claim is single-use, accepted is distinct from failure and indeterminate response, no mail in audit',async t=>{
 const db=await isolated(t),c=config(e);
 for(const state of ['accepted','failed','unknown']){
   const mail={template:'verify',to:'example@example.test',link:c.origin+'/confirm#verify='+randomUUID()};
   await stageMail(db,mail);
   let n=0;
   const send=()=>deliverMail(db,c,e,mail,null,async(url,init)=>{
     ++n;
     assert.equal(url,'https://api.resend.com/emails');assert.equal(init.headers['Idempotency-Key'],mail.deliveryId);
     if(state==='unknown')throw Error('network');
     return Response.json({id:randomUUID()},{status:state==='accepted'?200:422});
   });
   const results=await Promise.allSettled([send(),send()]);
   assert.equal(n,1);
   assert.equal(results.filter(r=>r.status==='rejected').length,state==='accepted'?0:1);
   const row=(await db.query('SELECT * FROM delivery_attempts WHERE id=$1',[mail.deliveryId])).rows[0];
   assert.equal(row.state,state);assert(!JSON.stringify(row).includes(mail.link));
 }
});
