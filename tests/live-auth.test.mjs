import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {lab,inbox,signup} from './helpers/identity.mjs';
import {isolated} from './helpers/postgres.mjs';
import {loadAdminAccess,PERMISSIONS} from '../server/admin-permissions.mjs';
import {approvedPolicies,authentication} from '../server/auth/index.mjs';
import {config} from '../server/config.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {checkIsolation} from '../server/auth/isolation.mjs';
import {authMessage} from '../server/auth/mail.mjs';
import {reviewedAuth,authorized,permittedRecipient} from '../server/activation.mjs';
import {pruneExpired} from '../server/auth/security.mjs';
import {address} from '../server/auth/accounts.mjs';

test('private schema, non-owner runtime, RLS and anonymous Data API role isolation',async t=>{
  const db=await isolated(t,{mode:'test'});
  const sql=(await readFile(new URL('../scripts/identity-grants.sql',import.meta.url),'utf8')).replace(/^BEGIN;|^COMMIT;/gm,'');
  const rollback=Error('rollback disposable roles');
  await assert.rejects(db.transaction(async tx=>{
    const {rows:[{schema}]}=await tx.query('SELECT current_schema() AS schema');
    assert.match(schema,/^qa_[0-9a-f]+$/);
    await tx.exec(`ALTER SCHEMA ${schema} RENAME TO stampy; SET LOCAL search_path TO stampy;
      CREATE ROLE stampy_runtime; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;`);
    await tx.exec(sql);
    await tx.exec(sql);
    await tx.exec('SET LOCAL ROLE stampy_runtime');
    await checkIsolation(tx);
    const auth=await authentication({...tx,transaction:run=>run(tx)},config());
    assert.equal(typeof auth.request,'function');
    assert.equal(await approvedPolicies(tx),false);
    const b=signup();
    await auth.request({method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{}},{appendHeader(){}},'signup',b,randomUUID());
    await auth.request({method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{}},{appendHeader(){}},'verify',
      {...b,token:(await inbox(b.email,'verify')).token},randomUUID());
    assert.equal((await tx.query("SELECT 1 FROM members WHERE status='ACTIVE'")).rowCount,1);
    assert.equal((await tx.query("SELECT has_table_privilege('members','DELETE') AS ok")).rows[0].ok,false);
    for(const role of ['anon','authenticated','service_role']){
      await tx.exec('SET LOCAL ROLE '+role+';SAVEPOINT exposed');
      await assert.rejects(tx.query('SELECT * FROM stampy.members'),{code:'42501'});
      await tx.exec('ROLLBACK TO exposed');
    }
    throw rollback;
  }),e=>e===rollback);
});

test('GoTrue direct signup disabled while server signup works, concurrent duplicates and delivery throttled',async t=>{
  const {request:r,db,raw}=await lab(t);
  const provider=identityProvider(config(),process.env);
  await provider.checkSettings();
  const b=signup();
  const direct=await fetch('http://127.0.0.1:59999/signup',{method:'POST',headers:{'Content-Type':'application/json','X-Supabase-Api-Version':'2024-01-01'},
    body:JSON.stringify({email:b.email,password:b.password})});
  assert.equal(direct.status,422);
  assert.equal((await direct.json()).code,'signup_disabled');
  const statuses=await Promise.all(['one','two'].map(async who=>(await raw(who,'/auth/signup',b)).status));
  assert.deepEqual(statuses.sort(),[200,409]);
  assert.equal((await db.query("SELECT 1 FROM external_intents WHERE kind='identity'")).rowCount,0);
  const previous=await inbox(b.email,'verify');
  await r('one','/auth/resend',b);
  assert.equal((await db.query("SELECT * FROM delivery_attempts WHERE template='verify'")).rowCount,1);
  await db.exec("UPDATE auth_links SET issued_at=now()-interval '70 seconds'");
  await r('one','/auth/resend',b);
  assert.equal((await db.query("SELECT * FROM delivery_attempts WHERE template='verify'")).rowCount,2);
  await r('one','/auth/verify',{...b,token:previous.token},400);
  await r('one','/auth/verify',{...b,token:(await inbox(b.email,'verify')).token});
  for(const email of ['.bad@example.com','bad.@example.com','a@-a.com','a@a-.com'])assert.throws(()=>address(email));
});

test('pending account recovers password, still requires latest verification and has no invented history',async t=>{
  const {request:r,db}=await lab(t);
  const b=signup(),next=randomUUID();
  await r('new','/auth/signup',b);
  const old=(await inbox(b.email,'verify')).token;
  await db.exec("UPDATE auth_links SET expires_at=now()-interval '1 second'");
  await pruneExpired(db);
  assert.equal((await db.query('SELECT 1 FROM auth_links')).rowCount,0);
  assert.equal((await db.query('SELECT 1 FROM consent_events')).rowCount,3);
  await r('new','/auth/forgot',b);
  const data=await r('new','/auth/reset',{email:b.email,token:(await inbox(b.email,'reset')).token,password:next,confirm:next});
  assert.equal(data.status,'VERIFY_EMAIL');
  await r('new','/auth/login',{...b,password:next},403);
  await r('new','/auth/verify',{...b,password:next,token:old},400);
  await r('new','/auth/verify',{...b,password:next,token:(await inbox(b.email,'verify')).token});
  await r('new','/auth/login',{...b,password:next});
  await r('new','/auth/onboard',{nickname:'체험단',region:'서울',categories:['cafe','beauty'],
    url:'https://blog.naver.com/sample',instagram:'https://www.instagram.com/sample/',youtube:'https://www.youtube.com/@sample'});
  const profile=await r('new','/reviewer/profile');
  assert.deepEqual(profile.links.map(l=>l.type),['blog','instagram','youtube']);
  assert.deepEqual((await r('new','/auth/account')).social,[]);
  assert.deepEqual(await r('new','/me/activity'),{ledger:[],stickers:[],applications:[],balance:0});
});

test('encrypted brand fields scoped to current organization and owner, never reviewer or invited colleague',async t=>{
  const {member,request:r,db}=await lab(t);
  const a=await member('a','business'),b=await member('b','business');
  await member('c');
  const values={nickname:'담당',organization:'매장',phone:'010-0000-0000',industry:'음식',site:'https://example.test/',
    description:'제품 소개',businessType:'개인',sns:'https://example.test/social',organization_id:b.organization_id};
  await r('a','/auth/brand-profile',{...values,site:'http://example.test'},422);
  await r('a','/auth/brand-profile',values);
  assert.equal((await r('a','/auth/account')).brand.description,values.description);
  assert.equal((await r('b','/auth/account')).brand.phone,undefined);
  assert.equal((await r('a','/privacy/export',{current:a.password})).brand[0].industry,values.industry);
  const {rows:[row]}=await db.query('SELECT * FROM brand_profiles');
  assert.equal(row.organization_id,a.organization_id);
  assert(!row.sealed.includes(values.phone));
  await r('a','/auth/team',{email:b.email});
  await r('b','/auth/join',{nickname:'팀원',token:(await inbox(b.email,'team')).token});
  assert.equal((await r('b','/auth/account')).brand,undefined);
  for(const who of ['b','c'])await r(who,'/auth/brand-profile',values,403);
});

test('54 SUPER_ADMIN permissions, explicit suspension and recovery, no session resurrection',async t=>{
  const {member,request:r,admin,db}=await lab(t);
  const owner=await admin(),a=await member('a');
  const access=await loadAdminAccess(db,owner.id);
  assert.equal(access.permissions.length,54);
  assert.deepEqual(access.permissions,Object.keys(PERMISSIONS).sort());
  const body={id:a.id,reason:'본인 요청 확인'};
  await r('a','/auth/restore',body,403);
  await r('ops','/auth/restore',body,403);
  await r('ops','/auth/suspend',body);
  await r('a','/me',undefined,401);
  await r('new','/auth/login',a,401);
  await r('ops','/auth/restore',body);
  await r('a','/me',undefined,401);
  await r('new','/auth/login',a);
  await r('new','/auth/withdraw',{current:a.password,confirm:true});
  await r('ops','/auth/restore',body,403);
  assert.equal((await db.query("SELECT 1 FROM audit_events WHERE action='account.restore'")).rowCount,1);
});

test('approved policies pinned to reviewed versions and separate identity/email/enrollment decisions',async t=>{
  const {admin,request:r,db}=await lab(t);
  await admin();
  const versions={service:'v1',privacy:'v1',marketing:'v1'};
  for(const [policy,version] of Object.entries(versions)){
    const doc={policy,version,title:'검수용 문안',body:'격리된 개발 검증용',reason:'검증',effective:'2026-01-01',
      impact:policy==='marketing'?'optional':'reconsent'};
    for(const action of ['draft','approve','publish'])await r('ops','/admin/console/policies',{...doc,action});
  }
  assert(await db.transaction(tx=>approvedPolicies(tx,versions)));
  assert(!await db.transaction(tx=>approvedPolicies(tx,{...versions,privacy:'v2'})));
  const c={hosted:true,mode:'staging',target:{origin:'https://stage.invalid',project:'https://project.supabase.co',
    database:'db.invalid/postgres/stampy',sender:'mail@example.invalid'}};
  const review={...c.target,mode:'staging',domain:'check-1',isolation:'check-2',directSignupBlocked:'check-3',identity:'check-4',email:'check-5'};
  assert(reviewedAuth(c,'identity',review)&&reviewedAuth(c,'email',review));
  assert(!reviewedAuth(c,'signup',review));
  const complete={...review,signup:'check-6',mailReceipt:'check-7',legal:'check-8',versions};
  assert(reviewedAuth(c,'signup',complete));
  assert(!reviewedAuth({...c,mode:'production'},'signup',complete));
  for(const k in c.target)assert(!reviewedAuth(c,'identity',{...review,[k]:'other'}));
  assert(!authorized(c,'signup'));
  assert(!permittedRecipient(c,{AUTH_TEST_RECIPIENTS:'owner@stampy.test'},'owner@stampy.test'));
});

test('five responsive Korean authentication messages have task, expiry, one-use notice, text fallback',()=>{
  for(const [template,expiry] of Object.entries({verify:'30분',reset:'15분',change:'30분',admin:'24시간',team:'24시간'})){
    const link='https://site.invalid/confirm#'+template+'='+randomUUID();
    const message=authMessage(template,link);
    assert(message.subject.startsWith('[STAMPEE]'));
    assert(message.html.includes('STAMPEE™'));
    assert(message.html.includes('width=device-width'));
    for(const content of [message.text,message.html]){
      for(const part of [link,expiry,'한 번만'])assert(content.includes(part));
      assert(!content.includes('테스트'));
    }
  }
});

test('Resend acceptance, verified delivery and bounce are distinct, replay-safe, redacted and time-bounded',async t=>{
  const db=await isolated(t);
  const {Webhook}=await import('svix');
  const {randomBytes}=await import('node:crypto');
  const {stageMail,deliverMail}=await import('../server/delivery.mjs');
  const {receiveMail}=await import('../server/auth/receipts.mjs');
  const origin='https://staging.invalid',c={hosted:true,mode:'staging',origin,selected:{EMAIL:'resend'}};
  const env={EMAIL_FROM:'sender@example.test',RESEND_API_KEY:randomUUID(),AUTH_SEND_ENABLED:'true'};
  const mail={template:'change',to:signup().email,link:origin+'/confirm#change='+randomUUID()};
  const id=randomUUID(),secret='whsec_'+randomBytes(32).toString('base64');
  const wh=new Webhook(secret);
  const payload=Buffer.from(JSON.stringify({type:'email.delivered',data:{email_id:id,to:[mail.to]}}));
  const sign=(body,date=new Date())=>{
    const msg=randomUUID();
    return {'svix-id':msg,'svix-timestamp':String(Math.floor(+date/1000)),
      'svix-signature':wh.sign(msg,date,body.toString())};
  };
  const headers=sign(payload);
  await assert.rejects(receiveMail(db,secret,payload,headers),{code:'MAIL_PENDING'});
  await stageMail(db,mail);
  await deliverMail(db,c,env,mail,null,async(url,init)=>{
    const {html,text}=JSON.parse(init.body);
    assert(html.includes(mail.link)&&text.includes(mail.link));
    return Response.json({id});
  });
  assert.equal((await db.query('SELECT * FROM auth_mail_results')).rowCount,0);
  await assert.rejects(receiveMail(db,secret,Buffer.from('{}'),headers),{code:'SIGNATURE'});
  await assert.rejects(receiveMail(db,secret,payload,sign(payload,new Date(Date.now()-700000))),{code:'SIGNATURE'});
  for(const h of [headers,headers,sign(payload)])await receiveMail(db,secret,payload,h);
  const bounce=Buffer.from(payload.toString().replace('delivered','bounced'));
  await receiveMail(db,secret,bounce,sign(bounce));
  const {rows}=await db.query('SELECT * FROM auth_mail_results r JOIN delivery_attempts a ON a.id=r.delivery_id');
  assert.deepEqual(rows.map(v=>v.outcome).sort(),['bounced','delivered']);
  for(const value of [id,mail.to,mail.link,secret])assert(!JSON.stringify(rows).includes(value));
});

test('managed settings probe rejects unsafe configuration and timeout, accepts a later safe response',async()=>{
  const e={APP_ENV:'staging',APP_BASE_URL:'https://staging.invalid',SUPABASE_URL:'https://fixture.supabase.co',
    SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+randomUUID(),SUPABASE_SERVER_SECRET_KEY:randomUUID(),
    DATABASE_URL:'postgresql://fixture.invalid/private',AUTH_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',
    AUTH_SEND_ENABLED:'true',RESEND_API_KEY:randomUUID(),EMAIL_FROM:'mail@example.test'};
  let attempt=0;
  const provider=identityProvider(config(e),e,async(url,opts)=>{
    assert.equal(url,e.SUPABASE_URL+'/auth/v1/settings');
    assert.equal(opts.headers.Authorization,undefined);
    assert.equal(opts.headers.apikey,e.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(opts.redirect,'error');
    attempt++;
    if(attempt===1)throw Error('timeout');
    return Response.json({disable_signup:attempt>2,mailer_autoconfirm:attempt===3,external:{email:true}});
  });
  for(let i=0;i<3;i++)await assert.rejects(provider.checkSettings(),{code:'IDENTITY'});
  await provider.checkSettings();
  assert.equal(attempt,4);
});
