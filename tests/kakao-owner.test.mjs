import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import {security,random,consent} from '../server/auth/security.mjs';
import {lab} from './helpers/identity.mjs';
import {chromium,until} from './helpers/chromium.mjs';
import {ownerCheckEnabled} from '../server/auth/kakao-owner.mjs';

const subject='9007199254740993';
const callbackPath='/api/v1/auth/callback/kakao';
const destination='/account#kakao-test';

// No real identity provider, mailbox or OAuth credentials. lab() creates a
// fresh PostgreSQL schema, and both HTTP servers listen only on loopback.
async function fixture(t){
  let app;
  const localFetch=globalThis.fetch;
  t.mock.method(globalThis,'fetch',(input,init)=>{
    const url=new URL(input instanceof Request?input.url:input);
    assert(url.protocol==='http:'&&url.hostname==='127.0.0.1','Expected only loopback requests');
    return localFetch(input,init);
  });
  const codes=new Map(),tokens=new Set(),privateValues=new Set([subject]);
  const opts={outcome:'success',profiles:0,logouts:0};
  const provider=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1'),p=url.searchParams;
    const json=(body,status=200)=>{
      res.writeHead(status,{'content-type':'application/json'});
      res.end(JSON.stringify(body));
    };
    const fail=()=>json({error:'invalid_request'},400);
    const redirect=app.origin+callbackPath;
    if(req.method==='GET'&&url.pathname==='/oauth/authorize'){
      if(p.get('client_id')!=='kakao'||p.get('redirect_uri')!==redirect||p.get('prompt')!=='login'||
         p.get('response_type')!=='code'||p.get('code_challenge_method')!=='S256'||
         !p.get('code_challenge')||!p.get('state')||p.has('client_secret'))return fail();
      const cb=new URL(redirect);
      cb.searchParams.set('state',p.get('state'));
      privateValues.add(p.get('state'));
      if(opts.outcome==='cancelled')cb.searchParams.set('error','access_denied');
      else{
        const code=randomUUID();
        privateValues.add(code);
        codes.set(code,p.get('code_challenge'));
        cb.searchParams.set('code',code);
      }
      res.writeHead(302,{location:cb.href});
      return res.end();
    }
    if(req.method==='POST'&&url.pathname==='/oauth/token'){
      let text='';
      for await(const part of req)text+=part;
      const form=new URLSearchParams(text),code=form.get('code');
      const challenge=codes.get(code);
      codes.delete(code);
      if(!challenge||form.get('client_id')!=='kakao'||!form.get('client_secret')||
         form.get('redirect_uri')!==redirect||form.get('grant_type')!=='authorization_code'||
         createHash('sha256').update(form.get('code_verifier')||'').digest('base64url')!==challenge)return fail();
      const access_token=randomUUID(),refresh_token=randomUUID();
      tokens.add(access_token);
      for(const value of [access_token,refresh_token,form.get('client_secret')])privateValues.add(value);
      return json({access_token,refresh_token,token_type:'Bearer',expires_in:600});
    }
    const token=/^Bearer (\S+)$/i.exec(req.headers.authorization??'')?.[1];
    if(req.method==='GET'&&url.pathname==='/kakao'&&p.size===1&&p.get('property_keys')==='["has_signed_up"]'&&tokens.has(token)){
      opts.profiles++;
      return json({id:JSON.rawJSON(subject),has_signed_up:opts.outcome!=='error'});
    }
    if(req.method==='POST'&&url.pathname==='/v1/user/logout'&&!url.search&&!req.headers.cookie&&tokens.delete(token)){
      opts.logouts++;
      if(opts.failCleanup)return json({code:-1},503);
      return json({id:JSON.rawJSON(subject)});
    }
    fail();
  });
  await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
  t.after(()=>provider.close());
  const mock='http://127.0.0.1:'+provider.address().port;
  app=await lab(t,mock);
  const {db,cookies,request,raw,runtime}=app;
  const sec=security(runtime,process.env);
  async function user(who,adminRole='SUPER_ADMIN'){
    const id=randomUUID(),role=adminRole?'admin':'reviewer';
    await db.query('INSERT INTO accounts(id,auth_subject,nickname) VALUES($1,$2,$3)',[id,randomUUID(),who]);
    await db.query('INSERT INTO account_roles VALUES($1,$2)',[id,role]);
    await db.query(`INSERT INTO members(account_id,email,role,status,verified_at,onboarded_at,enrolled_at)
      VALUES($1,$2,$3,'ACTIVE',now(),now(),CASE WHEN $3='admin' THEN now() END)`,[id,id+'@example.test',role]);
    if(adminRole)await db.query('INSERT INTO admin_role_assignments(account_id,role_id) VALUES($1,$2)',[id,adminRole]);
    else for(const policy of ['service','privacy'])await consent(db,id,policy,true);
    await session(who,id,!!adminRole);
    return id;
  }
  async function session(who,id,mfa=true){
    const sid=random();
    cookies[who]={stampy_sid:sid};
    await db.query(`INSERT INTO login_sessions(digest,account_id,expires_at,mfa_at)
      VALUES($1,$2,now()+interval '1 hour',CASE WHEN $3 THEN now() END)`,[sec.digest(sid),id,mfa]);
  }
  const owner=await user('owner');
  function privateCheck(value){
    const text=JSON.stringify(value);
    assert(![...privateValues].some(v=>text.includes(v)),'Kakao data exposed');
  }
  async function status(who='owner'){
    const data=await request(who,'/auth/status');
    privateCheck(data);
    assert.equal(data.pending,undefined);
    return data;
  }
  async function start(){
    const response=await request('owner','/auth/kakao-test',{});
    assert.deepEqual(Object.keys(response),['url']);
    const url=new URL(response.url);
    assert.equal(url.origin,mock);
    assert.equal(url.searchParams.get('redirect_uri'),app.origin+callbackPath);
    const {rows}=await db.query("SELECT provider,session_id IS NOT NULL AS bound,subject IS NULL AS empty FROM oauth_flows WHERE digest=$1",
      [sec.digest(url.searchParams.get('state'))]);
    assert.deepEqual(rows,[{provider:'kakao_test',bound:true,empty:true}]);
    assert(cookies.owner.stampy_kakao_flow&&!cookies.owner.stampy_flow);
    const result=await fetch(url,{redirect:'manual'});
    assert.equal(result.status,302);
    const cb=new URL(result.headers.get('location'));
    assert.equal(cb.origin+cb.pathname,app.origin+callbackPath);
    return cb;
  }
  async function finish(cb,who='owner'){
    const result=await raw(who,'/auth/callback/kakao'+cb.search);
    assert.equal(result.status,303);
    assert.equal(result.headers.get('cache-control'),'no-store');
    assert.equal(result.headers.get('referrer-policy'),'no-referrer');
    privateCheck([[...result.headers],await result.text()]);
    return result.headers.get('location');
  }
  return {...app,owner,user,session,start,finish,status,opts,privateCheck};
}

const diagnostic=(result=null,cleanupFailed=false,recent=true)=>({result,cleanupFailed,recent});
test('Kakao diagnostic cannot be enabled on production or an unreviewed site with keys and a flag',()=>{
  const e={KAKAO_ADMIN_TEST:'true',KAKAO_CLIENT_ID:random(),KAKAO_CLIENT_SECRET:random()};
  for(const mode of ['staging','production','test']){
    assert.equal(ownerCheckEnabled({mode,hosted:true,selected:{PAYMENT:'disabled'}},e),false);
  }
});
test('Kakao diagnostic requires a verified SUPER_ADMIN with recent MFA',async t=>{
  const {owner,user,session,status,request,db}=await fixture(t);
  await user('analyst','ANALYST');
  await user('reviewer',null);
  // Holding the management permission alone must not make someone an owner.
  await db.exec("UPDATE admin_roles SET permissions=array_append(permissions,'admin.permission.manage') WHERE id='ANALYST'");
  await session('beforeMfa',owner,false);
  for(const [who,role] of [['guest',undefined],['reviewer','reviewer'],['analyst','admin'],['beforeMfa','admin']]){
    const data=await status(who);
    assert.equal(data.user?.role,role);
    assert.equal(data.kakaoTest,undefined);
    await request(who,'/auth/kakao-test',{},who==='guest'?401:403);
  }
  assert.equal((await status('analyst')).user.manage,true);
  assert.deepEqual((await status()).kakaoTest,diagnostic());
  await request('owner','/auth/social',{provider:'kakao'},403);
  await db.query("UPDATE login_sessions SET mfa_at=now()-interval '11 minutes' WHERE account_id=$1",[owner]);
  assert.deepEqual((await status()).kakaoTest,diagnostic(null,false,false));
  await request('owner','/auth/kakao-test',{},403);
  assert.equal((await db.query('SELECT 1 FROM oauth_flows')).rowCount,0);
});

test('Kakao diagnostic reports only the result and never signs in or links an identity',async t=>{
  const {db,owner,user,session,opts,status,start,finish,privateCheck,cookies}=await fixture(t);
  const reviewer=await user('reviewer',null);
  // This Kakao subject already belongs to someone else.
  await db.query("INSERT INTO social_identities(provider,subject,account_id) VALUES('kakao',$1,$2)",[subject,reviewer]);
  await session('second',owner);
  const snapshot=async()=> (await db.query(`SELECT
    (SELECT jsonb_agg(a ORDER BY id) FROM accounts a) AS accounts,
    (SELECT jsonb_agg(m ORDER BY account_id) FROM members m) AS members,
    (SELECT jsonb_agg(i ORDER BY account_id) FROM social_identities i) AS identities,
    (SELECT jsonb_agg(id ORDER BY id) FROM login_sessions) AS sessions`)).rows;
  const before=await snapshot();
  for(const result of ['success','cancelled','error']){
    opts.outcome=result;
    assert.equal(await finish(await start()),destination);
    const data=await status();
    assert.equal(data.user.id,owner);
    assert.deepEqual(data.kakaoTest,diagnostic(result));
    // Copy all non-session cookies to a different session for the same owner.
    cookies.second={...cookies.owner,stampy_sid:cookies.second.stampy_sid};
    assert.deepEqual((await status('second')).kakaoTest,diagnostic());
    assert.deepEqual(await snapshot(),before);
    assert.equal((await db.query('SELECT 1 FROM oauth_flows')).rowCount,0);
    privateCheck((await db.query('SELECT * FROM audit_events')).rows);
  }
  assert.equal(opts.profiles,2);
  assert.equal(opts.logouts,2);
  opts.failCleanup=true;
  opts.outcome='success';
  assert.equal(await finish(await start()),destination);
  assert.equal((await status()).kakaoTest.cleanupFailed,true);
  assert.equal(opts.logouts,3);
  const audit=(await db.query("SELECT changes FROM audit_events WHERE action='admin.kakao_test'")).rows;
  assert.equal(audit.length,4);
  for(const {changes} of audit)assert.deepEqual(Object.keys(changes).sort(),['cleanupFailed','result']);
  assert.deepEqual(await snapshot(),before);
});

test('Kakao diagnostic rejects expired flows and expired MFA on return',async t=>{
  const {db,start,finish,status,opts}=await fixture(t);
  const expired=await start();
  await db.exec("UPDATE oauth_flows SET expires_at=now()-interval '1 second'");
  await finish(expired);
  assert.equal((await status()).kakaoTest.result,null);
  const stale=await start();
  await db.exec("UPDATE login_sessions SET mfa_at=now()-interval '11 minutes'");
  await finish(stale);
  assert.deepEqual((await status()).kakaoTest,diagnostic(null,false,false));
  assert.equal(opts.profiles,0);
});

test('Kakao diagnostic rejects wrong state, another session and callback replay',async t=>{
  const {owner,session,cookies,start,finish,status,opts}=await fixture(t);
  await session('second',owner);
  const invalid=await start();
  invalid.searchParams.set('state','kt.'+randomUUID());
  await finish(invalid);
  assert.notEqual((await status()).kakaoTest.result,'success');
  const wrongSession=await start();
  cookies.second={...cookies.owner,stampy_sid:cookies.second.stampy_sid};
  await finish(wrongSession,'second');
  for(const who of ['owner','second'])assert.notEqual((await status(who)).kakaoTest.result,'success');
  const cb=await start(),originalCookies={...cookies.owner};
  assert.equal(await finish(cb),destination);
  assert.deepEqual((await status()).kakaoTest,diagnostic('success'));
  const count=opts.profiles;
  cookies.owner=originalCookies;
  await finish(cb);
  assert.notEqual((await status()).kakaoTest.result,'success');
  assert.equal(opts.profiles,count);
});

test('Kakao diagnostic rechecks the owner role before exchanging the code',async t=>{
  const {owner,db,start,finish,status,opts}=await fixture(t);
  const cb=await start();
  await db.query("UPDATE admin_role_assignments SET role_id='ANALYST' WHERE account_id=$1",[owner]);
  await finish(cb);
  assert.equal((await status()).kakaoTest,undefined);
  assert.equal(opts.profiles,0);
  assert.equal((await db.query('SELECT 1 FROM social_identities')).rowCount,0);
});

test('Chromium shows the Kakao diagnostic result on the owner account page',async t=>{
  const {origin,cookies,user,opts,privateCheck}=await fixture(t);
  await user('analyst','ANALYST');
  const {cdp,click,waitFor,has,evaluate,widthFits,exceptions}=await chromium(t,null,{origin});
  const button='#kakao-test button[type=submit]';
  await cdp('Emulation.setDeviceMetricsOverride',{width:360,height:760,deviceScaleFactor:1,mobile:true});
  async function visit(who){
    await cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies[who].stampy_sid,httpOnly:true,sameSite:'Lax'});
    await cdp('Page.navigate',{url:origin+'/account'});
  }
  await visit('analyst');
  await waitFor('[data-action=mfa]');
  assert.equal(await has('#kakao-test'),false);
  await visit('owner');
  await waitFor(button);
  await click(button);
  await until(()=>evaluate("location.pathname+location.hash==='/account#kakao-test'"),'Kakao diagnostic return');
  await until(()=>evaluate("document.querySelector('#kakao-test [role=status]')?.textContent.includes('연동 성공')"),'Kakao result');
  privateCheck(await evaluate('[location.href,document.body.innerText,localStorage,sessionStorage]'));
  assert.equal(opts.profiles,1);
  assert.equal(opts.logouts,1);
  assert(await widthFits());
  assert.deepEqual(exceptions,[]);
});
