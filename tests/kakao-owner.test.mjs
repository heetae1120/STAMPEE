import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Secret,TOTP} from 'otpauth';
import {createHash,randomUUID} from 'node:crypto';
import {security,random,consent} from '../server/auth/security.mjs';
import {authentication} from '../server/auth/index.mjs';
import {lab} from './helpers/identity.mjs';
import {chromium,until} from './helpers/chromium.mjs';
import {ownerCheckEnabled,ownerTrialEnabled} from '../server/auth/kakao-owner.mjs';

const subject='9007199254740993';
const callbackPath='/api/v1/auth/callback/kakao';
const destination='/account#kakao-test';
const trialDestination='/signup?trial=kakao';
const trialConsent={privacy:true,version:'owner-v1'};
const enrollment=role=>({...trialConsent,role,service:true,social:true});

// No real identity provider, mailbox or OAuth credentials. lab() creates a
// fresh PostgreSQL schema, and both HTTP servers listen only on loopback.
async function fixture(t,trial=false,campaigns=true){
  let app;
  const localFetch=globalThis.fetch;
  t.mock.method(globalThis,'fetch',(input,init)=>{
    const url=new URL(input instanceof Request?input.url:input);
    assert(url.protocol==='http:'&&url.hostname==='127.0.0.1','Expected only loopback requests');
    return localFetch(input,init);
  });
  const codes=new Map(),tokens=new Set(),privateValues=new Set([subject]);
  const opts={outcome:'success',profiles:0,logouts:0,subject};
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
      privateValues.add(opts.subject);
      return json({id:JSON.rawJSON(opts.subject),has_signed_up:opts.outcome!=='error'});
    }
    if(req.method==='POST'&&url.pathname==='/v1/user/logout'&&!url.search&&!req.headers.cookie&&tokens.delete(token)){
      opts.logouts++;
      if(opts.failCleanup)return json({code:-1},503);
      return json({id:JSON.rawJSON(opts.subject)});
    }
    fail();
  });
  await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
  t.after(()=>provider.close());
  const mock='http://127.0.0.1:'+provider.address().port;
  app=await lab(t,mock,trial,campaigns);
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
    if(trial){
      assert.equal(data.signupEnabled,false);
      assert.equal(data.socialSignupEnabled,false);
      assert.deepEqual(data.providers,[]);
    }
    return data;
  }
  async function start(mode=trial?'enroll':'diagnostic'){
    const [action,body,provider,prefix,cookie]={
      diagnostic:['kakao-test',{},'kakao_test','kt.','stampy_kakao_flow'],
      enroll:['kakao-trial',trialConsent,'kakao_trial','ks.','stampy_kakao_trial'],
      reauth:['social',{provider:'kakao',reauth:true},'kakao_reauth','kr.','stampy_kakao_trial']
    }[mode];
    const response=await request('owner','/auth/'+action,body);
    assert.deepEqual(Object.keys(response),['url']);
    const url=new URL(response.url);
    assert.equal(url.origin,mock);
    assert.equal(url.searchParams.get('redirect_uri'),app.origin+callbackPath);
    const {rows}=await db.query("SELECT provider,session_id IS NOT NULL AS bound,subject IS NULL AS empty FROM oauth_flows WHERE digest=$1",
      [sec.digest(url.searchParams.get('state'))]);
    assert.deepEqual(rows,[{provider,bound:true,empty:true}]);
    assert(url.searchParams.get('state').startsWith(prefix));
    assert(cookies.owner[cookie]&&!cookies.owner.stampy_flow);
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
  return {...app,mock,owner,user,session,start,finish,status,opts,privateCheck};
}

const diagnostic=(result=null,cleanupFailed=false,recent=true)=>({result,cleanupFailed,recent});
test('Kakao diagnostic cannot be enabled on production or an unreviewed site with keys and a flag',()=>{
  const e={KAKAO_ADMIN_TEST:'true',KAKAO_CLIENT_ID:random(),KAKAO_CLIENT_SECRET:random()};
  for(const mode of ['staging','production','test']){
    const runtime={mode,hosted:true,selected:{PAYMENT:'disabled'}};
    assert.equal(ownerCheckEnabled(runtime,e),false);
    assert.equal(ownerTrialEnabled(runtime,{...e,PUBLIC_SIGNUP_ENABLED:'false',PAYMENT_ENABLED:'false',KAKAO_OWNER_SIGNUP:'true'}),false);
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
  assert.equal((await status()).kakaoTrial,undefined);
  await request('owner','/auth/kakao-trial',trialConsent,403);
  await request('owner','/auth/kakao-enroll',enrollment('business'),403);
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

test('Private Kakao trial keeps public login and signup closed and requires a consenting, recently verified owner',async t=>{
  const {owner,user,session,status,request,raw,db}=await fixture(t,true);
  await user('analyst','ANALYST');
  await user('reviewer',null);
  await session('beforeMfa',owner,false);
  const decline=async(who,path,body,allowed)=>{
    const response=await raw(who,'/auth/'+path,body);
    assert(allowed.includes(response.status),path+' returned '+response.status);
    await response.body.cancel();
  };
  for(const who of ['guest','reviewer','analyst','beforeMfa']){
    assert.equal((await status(who)).kakaoTrial,undefined);
    const allowed=who==='guest'?[401,403]:[403];
    await decline(who,'kakao-trial',trialConsent,allowed);
    await decline(who,'kakao-enroll',enrollment('reviewer'),allowed);
  }
  for(const provider of ['kakao','naver']){
    await decline('guest','social',{provider},[403,503]);
    await decline('guest','signup',{...enrollment('reviewer'),socialOnly:true,provider},[403]);
  }
  const {kakaoTrial}=await status();
  assert.equal(kakaoTrial.version,trialConsent.version);
  assert.equal(kakaoTrial.recent,true);
  assert.equal(kakaoTrial.pending,false);
  await request('owner','/auth/kakao-trial',{...trialConsent,privacy:false},422);
  await request('owner','/auth/kakao-trial',{...trialConsent,version:'outdated'},422);
  await request('owner','/auth/kakao-enroll',enrollment('business'),403);
  await db.query("UPDATE login_sessions SET mfa_at=now()-interval '11 minutes' WHERE account_id=$1",[owner]);
  assert.equal((await status()).kakaoTrial.recent,false);
  await request('owner','/auth/kakao-trial',trialConsent,403);
  assert.equal((await db.query('SELECT 1 FROM oauth_flows')).rowCount,0);
});

test('Private Kakao authorization rejects cancellation, failed profiles, another session and expired MFA',async t=>{
  const {owner,session,cookies,status,start,finish,opts,db,request}=await fixture(t,true);
  await session('second',owner);
  for(const outcome of ['cancelled','error']){
    opts.outcome=outcome;
    assert.notEqual(await finish(await start()),trialDestination);
    assert.equal((await status()).kakaoTrial.pending,false);
  }
  opts.outcome='success';
  const wrong=await start();
  cookies.second={...cookies.owner,stampy_sid:cookies.second.stampy_sid};
  assert.notEqual(await finish(wrong,'second'),trialDestination);
  assert.equal((await status('second')).kakaoTrial.pending,false);
  const expired=await start();
  await db.exec("UPDATE oauth_flows SET expires_at=now()-interval '1 second'");
  assert.notEqual(await finish(expired),trialDestination);
  const stale=await start();
  await db.exec("UPDATE login_sessions SET mfa_at=now()-interval '11 minutes'");
  assert.notEqual(await finish(stale),trialDestination);
  await request('owner','/auth/kakao-enroll',enrollment('reviewer'),403);
  assert.equal(opts.profiles,1);
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,1);
  assert.equal((await db.query('SELECT 1 FROM social_identities')).rowCount,0);
});

test('Owner trial ticket is isolated from the diagnostic, tied to the original session, and checked again at enrollment',async t=>{
  const {owner,session,cookies,status,start,finish,request,db,privateCheck}=await fixture(t,true);
  const enroll=who=>request(who,'/auth/kakao-enroll',enrollment('business'),403);
  assert.equal(await finish(await start('diagnostic')),destination);
  await enroll('owner');
  await session('second',owner);
  assert.equal(await finish(await start()),trialDestination);
  assert.equal((await status()).kakaoTrial.pending,true);
  cookies.second={...cookies.owner,stampy_sid:cookies.second.stampy_sid};
  assert.equal((await status('second')).kakaoTrial.pending,false);
  await enroll('second');
  const body=enrollment('business');
  for(const override of [{role:'admin'},{service:false},{privacy:false},{social:false},{version:'stale'}]){
    await request('owner','/auth/kakao-enroll',{...body,...override},422);
  }
  assert.equal((await status()).kakaoTrial.pending,true);
  await db.exec("UPDATE oauth_flows SET expires_at=now()-interval '1 second'");
  await enroll('owner');
  assert.equal((await status()).kakaoTrial.pending,false);
  assert.equal(await finish(await start()),trialDestination);
  await db.query("UPDATE admin_role_assignments SET role_id='ANALYST' WHERE account_id=$1",[owner]);
  await enroll('owner');
  assert.equal((await status()).kakaoTrial,undefined);
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,1);
  privateCheck((await db.query('SELECT * FROM audit_events')).rows);
});

test('One Kakao identity can enter separate brand and reviewer trials without modifying the owner or public identity',async t=>{
  const {owner,user,session,cookies,status,start,finish,request,db,privateCheck,opts}=await fixture(t,true);
  const existing=await user('regular',null);
  await db.query("INSERT INTO social_identities(provider,subject,account_id) VALUES('kakao',$1,$2)",[subject,existing]);
  const profiles=new Map();
  for(const role of ['business','reviewer','business','reviewer']){
    if(profiles.size)await session('owner',owner);
    assert.equal(await finish(await start()),trialDestination);
    const data=await status();
    assert.equal(data.user.id,owner);
    assert.equal(data.kakaoTrial.pending,true);
    cookies.replay={...cookies.owner};
    privateCheck(await request('owner','/auth/kakao-enroll',enrollment(role)));
    const {user:member,kakaoTrial}=await status();
    assert.equal(kakaoTrial,undefined);
    assert.equal(member.role,role);
    assert.equal(member.socialOnly,true);
    assert.equal(member.ready,profiles.has(role));
    assert(!member.manage&&!member.mfa);
    assert(![existing,owner].includes(member.id));
    assert.equal((await status('replay')).user,null);
    await request('replay','/auth/kakao-enroll',enrollment(role),403);
    assert(!cookies.owner.stampy_kakao_trial);
    if(profiles.has(role))assert.equal(member.id,profiles.get(role));
    else{
      assert(![...profiles.values()].includes(member.id));
      profiles.set(role,member.id);
      await request('owner','/auth/onboard',{nickname:'시험계정',organization:'브랜드 시험',region:'서울'});
    }
    assert.equal((await status()).user.ready,true);
    await request('owner','/admin/console/inbox',undefined,403);
    const account=await request('owner','/auth/account');
    privateCheck(account);
    assert.equal(account.email,null);
    assert.equal(account.teams.length,role==='business'?1:0);
    for(const policy of ['service','privacy'])assert(account.history.some(p=>p.policy===policy&&p.accepted));
    assert(!account.history.some(p=>p.policy==='marketing'&&p.accepted));
    await request('owner','/auth/logout',{});
  }
  assert.equal(opts.profiles,4);
  assert.equal(opts.logouts,4);
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,4);
  assert.equal((await db.query('SELECT 1 FROM oauth_flows')).rowCount,0);
  assert.equal((await db.query('SELECT 1 FROM social_identities WHERE account_id=$1',[owner])).rowCount,0);
  const identities=(await db.query('SELECT subject FROM social_identities WHERE account_id<>$1',[existing])).rows;
  privateCheck(identities);
  assert.equal(new Set(identities.map(row=>row.subject)).size,2);
  privateCheck((await db.query('SELECT * FROM audit_events')).rows);
  await session('owner',owner);
  assert.equal((await status()).user.role,'admin');
});

test('Signup pause blocks each private signup stage and disabling trial mode invalidates only the trial session',async t=>{
  const {db,runtime,mock,owner,session,start,finish,status,request,opts}=await fixture(t,true);
  const pause=value=>db.query("UPDATE platform_settings SET value=$1::jsonb WHERE key='pause.signup'",[value]);
  const callback=await start();
  await pause(true);
  assert.equal((await status()).kakaoTrial,undefined);
  assert.equal((await status('guest')).trialEntry,undefined);
  await request('owner','/auth/kakao-trial',trialConsent,503);
  assert.notEqual(await finish(callback),trialDestination);
  assert.equal(opts.profiles,0);
  await pause(false);
  assert.equal(await finish(await start()),trialDestination);
  const body=enrollment('reviewer');
  await pause(true);
  await request('owner','/auth/kakao-enroll',body,503);
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,1);
  await pause(false);
  await request('owner','/auth/kakao-enroll',body);
  assert.equal((await status()).user.role,'reviewer');
  await session('another',owner);
  // Simulate startup after the separate public Kakao provider becomes available.
  await authentication(db,runtime,{mock,trial:false});
  assert.equal((await status()).user,null);
  assert.equal((await status('another')).user.id,owner);
  assert.equal((await db.query('SELECT 1 FROM social_identities')).rowCount,1);
});

test('Trial fails closed on unconfirmed revocation, cancellation and replay, and rechecks the enrolled Kakao identity',async t=>{
  const {cookies,start,finish,request,db,privateCheck,opts,status}=await fixture(t,true);
  opts.failCleanup=true;
  assert.notEqual(await finish(await start()),trialDestination);
  assert.equal((await status()).kakaoTrial.pending,false);
  opts.failCleanup=false;
  const callback=await start();
  const before={...cookies.owner};
  assert.equal(await finish(callback),trialDestination);
  privateCheck((await db.query('SELECT * FROM oauth_flows')).rows);
  await request('owner','/auth/kakao-trial-cancel',{});
  assert.equal((await status()).kakaoTrial.pending,false);
  cookies.owner=before;
  assert.notEqual(await finish(callback),trialDestination);
  const body=enrollment('reviewer');
  await request('owner','/auth/kakao-enroll',body,403);
  assert.equal(await finish(await start()),trialDestination);
  await request('owner','/auth/kakao-enroll',body);
  await request('owner','/auth/onboard',{nickname:'인증시험',region:'서울'});
  const member=(await status()).user.id;
  opts.subject='9007199254740992';
  assert.equal(await finish(await start('reauth')),'/account?social=error');
  assert.equal((await status()).user.recentSocialAuth,false);
  opts.subject=subject;
  assert.equal(await finish(await start('reauth')),'/account?reauth=1');
  const {user}=await status();
  assert.equal(user.id,member);
  assert.equal(user.recentSocialAuth,true);
  assert.equal((await db.query('SELECT 1 FROM social_identities')).rowCount,1);
  privateCheck((await db.query('SELECT * FROM audit_events')).rows);
  const withdrawn=await request('owner','/auth/withdraw',{confirm:true});
  assert.equal(withdrawn.status,'WITHDRAWN');
  assert.equal((await db.query('SELECT 1 FROM social_identities')).rowCount,0);
  assert.equal((await status()).user,null);
});

test('Chromium 360px enters private Kakao signup, chooses a brand and reaches the new member profile',async t=>{
  const {origin,cookies,privateCheck,opts}=await fixture(t,true);
  const {cdp,click,waitFor,has,evaluate,widthFits,exceptions}=await chromium(t,null,{origin});
  await cdp('Emulation.setDeviceMetricsOverride',{width:360,height:760,deviceScaleFactor:1,mobile:true});
  await cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies.owner.stampy_sid,httpOnly:true,sameSite:'Lax'});
  await cdp('Page.navigate',{url:origin+'/account'});
  const trial='form[data-action=kakao-trial]',enroll='form[data-action=kakao-enroll]';
  await waitFor(trial+' [name=privacy]');
  assert.equal(await has(trial+' [name=privacy]:checked'),false);
  await click(trial+' [name=privacy]');
  await click(trial+' button[type=submit]');
  await until(()=>evaluate("location.pathname+location.search==='/signup?trial=kakao'"),'private role choice');
  await waitFor('a[href*="role=business"]');
  assert(await has('a[href*="role=reviewer"]'));
  assert(await widthFits());
  await click('a[href*="role=business"]');
  await waitFor(enroll+' [name=service]');
  assert.equal(await has(enroll+' input:checked, input[type=email], input[type=password]'),false);
  for(const name of ['service','privacy','social'])await click(enroll+' [name='+name+']');
  assert(await widthFits());
  await click(enroll+' button[type=submit]');
  await waitFor('[data-action=onboard] [name=organization]');
  assert.equal(await evaluate('location.pathname'),'/onboarding');
  privateCheck(await evaluate('[location.href,document.body.innerText,localStorage,sessionStorage]'));
  assert.equal(opts.profiles,1);
  assert.equal(opts.logouts,1);
  assert(await widthFits());
  assert.deepEqual(exceptions,[]);
});

test('Private entry routes guests to the admin gate and an owner can renew MFA and join as reviewer',async t=>{
  const {origin,cookies,db,owner,runtime}=await fixture(t,true);
  const {cdp,click,waitFor,has,fill,evaluate,widthFits,exceptions}=await chromium(t,null,{origin});
  const start='/account#kakao-signup';
  const admin='/admin-login?next='+encodeURIComponent(start);
  await cdp('Page.navigate',{url:origin+start});
  await waitFor('form[data-action=login]');
  assert.equal(await evaluate('location.pathname+location.search'),admin);
  assert.equal(await has('[data-action=kakao-trial]'),false);
  const seed=new Secret({size:20}).base32;
  await db.query('UPDATE members SET factor=$2 WHERE account_id=$1',[owner,security(runtime,process.env).encrypt(owner,seed)]);
  await db.query("UPDATE login_sessions SET mfa_at=now()-interval '12 minutes' WHERE account_id=$1",[owner]);
  await cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies.owner.stampy_sid,httpOnly:true,sameSite:'Lax'});
  await cdp('Page.navigate',{url:origin+start});
  const mfa='#kakao-signup [data-action=mfa]';
  await waitFor(mfa+' [name=code]');
  await fill(mfa+' [name=code]',new TOTP({secret:seed}).generate());
  await click(mfa+' button[type=submit]');
  const trial='form[data-action=kakao-trial]',enroll='form[data-action=kakao-enroll]';
  await waitFor(trial+' [name=privacy]');
  assert.equal(await evaluate('location.pathname+location.hash'),start);
  await click(trial+' [name=privacy]');
  await click(trial+' button[type=submit]');
  await waitFor('a[href*="role=reviewer"]');
  await click('a[href*="role=reviewer"]');
  await waitFor(enroll+' [name=service]');
  for(const name of ['service','privacy','social'])await click(enroll+' [name='+name+']');
  await click(enroll+' button[type=submit]');
  await waitFor('[data-action=onboard] [name=nickname]');
  assert.equal(await has('[name=organization]'),false);
  await fill('[name=nickname]','체험테스트');
  await click('[data-action=onboard] button[type=submit]');
  await until(()=>evaluate("location.pathname==='/my'"),'reviewer home');
  assert(await widthFits());
  assert.deepEqual(exceptions,[]);
});

const boardPath='/auth/trial-campaigns';
const trialListing=()=>({
  action:'publish',title:'성수 신메뉴 체험단',place:'성수 시험 매장',benefit:'디저트 2인 세트',
  mission:'시식 후 사진 세 장과 후기를 올려주세요.',channel:'blog',capacity:2,
  deadline:new Date(Date.now()+7*86400000).toISOString().slice(0,10)
});
// Separate cookie jars model two independent browser profiles. Each role still
// requires its own authenticated owner session and Kakao authorization.
async function trialBoardMember(app,role,who=role,identity=subject){
  const {owner,session,opts,start,finish,request,cookies,status}=app;
  await session('owner',owner);
  opts.subject=identity;
  assert.equal(await finish(await start()),trialDestination);
  await request('owner','/auth/kakao-enroll',enrollment(role));
  if(!(await status()).user.ready){
    await request('owner',boardPath,undefined,403);
    await request('owner','/auth/onboard',{nickname:role==='business'?'시험사장':'체험테스트',organization:'시험 브랜드',region:'서울'});
  }
  cookies[who]={...cookies.owner};
  return status(who);
}

test('Trial board keeps publication and the whole application cycle private and unbilled',async t=>{
  const app=await fixture(t,true);
  const {db,request,raw,privateCheck,status}=app;
  const brand=await trialBoardMember(app,'business');
  assert.equal(brand.trialCampaigns,true);
  assert.equal(brand.user.verification,'pending');
  const listing=trialListing();
  const posted=await request('business',boardPath,listing);
  assert.equal(posted.paired,false);
  assert.equal(posted.campaigns.length,1);
  const [item]=posted.campaigns;
  assert.equal(item.brand,'시험 브랜드');
  assert.equal(item.title,listing.title);
  assert.equal(item.deadline,listing.deadline);
  assert.equal(item.count,0);
  assert.equal(item.open,true);
  const reviewer=await trialBoardMember(app,'reviewer');
  assert.equal(reviewer.trialCampaigns,true);
  const board=await request('reviewer',boardPath);
  assert.equal(board.paired,true);
  assert.equal(board.campaigns[0].id,item.id);
  assert.equal(board.campaigns[0].applied,false);
  assert.equal(board.campaigns[0].applicants,undefined);
  const apply={action:'apply',campaignId:item.id,message:'사진과 함께 후기를 남기겠습니다.'};
  const withdraw={action:'withdraw',campaignId:item.id};
  const [first,second]=await Promise.all([raw('reviewer',boardPath,apply),raw('reviewer',boardPath,apply)]);
  assert.deepEqual([first.status,second.status].sort(),[200,409]);
  await Promise.all([first.json(),second.json()]);
  const applied=await request('reviewer',boardPath);
  assert.equal(applied.campaigns[0].applied,true);
  assert.equal(applied.campaigns[0].applicants,undefined);
  const inbox=await request('business',boardPath);
  assert.equal(inbox.paired,true);
  assert.equal(inbox.campaigns[0].count,1);
  const {applicants}=inbox.campaigns[0];
  assert.equal(applicants.length,1);
  assert.equal(applicants[0].nickname,'체험테스트');
  assert.equal(applicants[0].message,apply.message);
  assert(Number.isFinite(Date.parse(applicants[0].appliedAt)));
  privateCheck([inbox,applied,(await db.query('SELECT * FROM audit_events')).rows]);
  assert(!(await db.query('SELECT 1 FROM audit_events e WHERE strpos(to_jsonb(e)::text,$1)>0',[apply.message])).rowCount);
  assert.equal((await request('reviewer',boardPath,withdraw)).campaigns[0].applied,false);
  assert.deepEqual((await request('business',boardPath)).campaigns[0].applicants,[]);
  assert.equal((await request('reviewer',boardPath,apply)).campaigns[0].applied,true);
  await request('reviewer',boardPath,withdraw);
  const closed=await request('business',boardPath,{action:'close',campaignId:item.id});
  assert.equal(closed.campaigns[0].open,false);
  await request('reviewer',boardPath,apply,409);
  assert.equal((await status('business')).user.verification,'pending');
  assert.deepEqual((await db.query('SELECT state FROM organization_checks')).rows,[{state:'pending'}]);
  for(const table of ['campaigns','applications','sale_orders','sale_payments','sale_rights','stamp_ledger','notifications','email_outbox']){
    assert.equal((await db.query('SELECT 1 FROM '+table+' LIMIT 1')).rowCount,0,table);
  }
});

test('Trial board rechecks role, Kakao pairing, CSRF, recruitment pause and session validity',async t=>{
  const app=await fixture(t,true);
  const {request,raw,db,user,status,cookies}=app;
  await user('regular',null);
  const listing=trialListing();
  for(const who of ['guest','owner','regular']){
    assert(!(await status(who)).trialCampaigns);
    const denied=who==='guest'?401:403;
    await request(who,boardPath,undefined,denied);
    await request(who,boardPath,listing,denied);
  }
  await trialBoardMember(app,'business');
  const csrf=await raw('business',boardPath,listing,{'X-Stampy':''});
  assert.equal(csrf.status,403);
  await csrf.body.cancel();
  for(const invalid of [{capacity:0},{deadline:'2000-02-29'},{channel:'invalid'},{title:' '}]){
    await request('business',boardPath,{...listing,...invalid},422);
  }
  const pause=value=>db.query("UPDATE platform_settings SET value=$1::jsonb WHERE key='pause.recruitment'",[value]);
  await pause(true);
  await request('business',boardPath,listing,503);
  await pause(false);
  const {campaigns}=await request('business',boardPath,listing);
  assert.equal(campaigns.length,1);
  const campaignId=campaigns[0].id;
  const apply={action:'apply',campaignId,message:'테스트 신청'};
  await request('business',boardPath,apply,403);
  await trialBoardMember(app,'reviewer','unrelated','9007199254740992');
  assert.deepEqual((await request('unrelated',boardPath)).campaigns,[]);
  await request('unrelated',boardPath,apply,404);
  await trialBoardMember(app,'reviewer');
  await request('reviewer',boardPath,listing,403);
  await request('reviewer',boardPath,{action:'close',campaignId},403);
  await pause(true);
  await request('reviewer',boardPath,apply,503);
  await pause(false);
  cookies.stale={...cookies.reviewer};
  await request('reviewer','/auth/logout',{});
  await request('stale',boardPath,undefined,401);
  await request('stale',boardPath,apply,401);
  assert.equal((await request('business',boardPath)).campaigns[0].count,0);
});

test('Trial board requires its own opt-in even for an enrolled trial brand',async t=>{
  const app=await fixture(t,true,false);
  const brand=await trialBoardMember(app,'business');
  assert.equal(brand.trialMember,true);
  assert(!brand.trialCampaigns);
  await app.request('business',boardPath,undefined,403);
  await app.request('business',boardPath,trialListing(),403);
});

test('Trial board Chromium mobile posts from brand, applies from reviewer and displays the saved message to the brand',async t=>{
  const app=await fixture(t,true);
  const {origin,cookies}=app;
  const {cdp,click,waitFor,fill,evaluate,widthFits,exceptions,has}=await chromium(t,null,{origin});
  const page=async(role,path)=>{
    await cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies[role].stampy_sid,httpOnly:true,sameSite:'Lax'});
    await cdp('Page.navigate',{url:origin+path});
  };
  await cdp('Emulation.setDeviceMetricsOverride',{width:360,height:780,deviceScaleFactor:1,mobile:true});
  await trialBoardMember(app,'business');
  await page('business','/business');
  await waitFor('.trial-entryway a[href="/business/trial"]');
  await click('.trial-entryway a');
  await waitFor('.trial-compose [name=title]');
  assert(await widthFits());
  await fill('[name=title]','성수동 빵집 체험');
  await click('.trial-board .ui-panel-head button');
  assert.equal(await evaluate('document.querySelector("[name=title]").value'),'성수동 빵집 체험');
  await click('.trial-compose button[type=submit]');
  await waitFor('.trial-applicants');
  assert(await widthFits());
  assert.equal(await evaluate('document.querySelector(".trial-help input").value'),origin+'/account#kakao-signup');
  await trialBoardMember(app,'reviewer');
  await page('reviewer','/my');
  await waitFor('.trial-entryway a[href="/my/trial"]');
  await click('.trial-entryway a');
  await waitFor('.trial-compose textarea[name=message]');
  assert(await widthFits());
  assert(await evaluate('document.querySelector(".trial-board").innerText.includes("성수동 빵집 체험")'));
  await fill('.trial-compose textarea','신메뉴 시식 후기를 쓰겠습니다.');
  await click('.trial-compose button[type=submit]');
  await waitFor('.trial-board .ui-status[data-tone=ok]');
  assert.equal(await has('.trial-compose'),false);
  assert(await widthFits());
  await cdp('Page.reload');
  await waitFor('.trial-board .ui-status[data-tone=ok]');
  await page('business','/business/trial');
  await waitFor('.trial-receipt');
  assert(await widthFits());
  const receipt=await evaluate('document.querySelector(".trial-receipt").innerText');
  assert.match(receipt,/체험테스트/);
  assert.match(receipt,/신메뉴 시식 후기를 쓰겠습니다/);
  await cdp('Emulation.setDeviceMetricsOverride',{width:1366,height:900,deviceScaleFactor:1,mobile:false});
  assert(await widthFits());
  assert.deepEqual(exceptions,[]);
});

async function returningBrandLab(t){
  const app=await fixture(t,true);
  const {db,runtime,mock,owner,session}=app;
  const brand=await trialBoardMember(app,'business');
  Object.assign(runtime.auth,await authentication(db,runtime,{mock,trial:true,env:{
    ...process.env,KAKAO_TRIAL_CAMPAIGNS:'true',KAKAO_EXISTING_ONLY:'true'
  }}));
  await session('owner',owner);
  return {...app,brand};
}
test('Existing brand entry accepts only a matching active brand and never registers an identity',async t=>{
  const {db,brand,opts,start,finish,status,request}=await returningBrandLab(t);
  assert.equal((await status('guest')).trialExistingOnly,true);
  await request('guest','/auth/signup',enrollment('reviewer'),403);
  opts.subject='9007199254740992';
  await finish(await start());
  assert.deepEqual((await status()).kakaoTrial.existing,[]);
  for(const role of ['business','reviewer']){
    assert.equal((await request('owner','/auth/kakao-enroll',{...enrollment(role),existingOnly:false},403)).code,'EXISTING_BRAND_ONLY');
  }
  opts.subject=subject;
  await finish(await start());
  assert.deepEqual((await status()).kakaoTrial.existing,['business']);
  await request('owner','/auth/kakao-enroll',enrollment('reviewer'),403);
  await db.query("UPDATE members SET status='SUSPENDED' WHERE account_id=$1",[brand.user.id]);
  assert.deepEqual((await status()).kakaoTrial.existing,[]);
  await request('owner','/auth/kakao-enroll',enrollment('business'),403);
  await db.query("UPDATE members SET status='ACTIVE' WHERE account_id=$1",[brand.user.id]);
  await request('owner','/auth/kakao-enroll',enrollment('business'));
  assert.equal((await status()).user.id,brand.user.id);
  await request('owner','/admin/reviewer-premier',undefined,403);
  await request('owner','/reviewer/membership',undefined,403);
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,2);
  assert.equal((await db.query('SELECT 1 FROM social_identities')).rowCount,1);
});

test('Existing brand entry and Premier review keep their authentication and role boundaries in Chromium',async t=>{
  const {origin,cookies}=await returningBrandLab(t);
  const {cdp,click,fill,waitFor,has,evaluate,widthFits,exceptions}=await chromium(t,null,{origin});
  const go=path=>cdp('Page.navigate',{url:origin+path});
  const path='/business/campaigns/new?entry=member';
  await go(path);await waitFor('form[data-action=login]');
  assert.equal(await evaluate('location.pathname+location.search'),'/admin-login?next='+encodeURIComponent('/account#kakao-signup'));
  await go('/admin/premier');await waitFor('form[data-action=login]');
  await until(()=>evaluate('location.search.includes("admin%2Fpremier")'),'admin sign-in gate');
  await cdp('Network.setCookie',{url:origin,name:'stampy_sid',value:cookies.owner.stampy_sid,httpOnly:true,sameSite:'Lax'});
  await go('/admin/premier');
  await until(()=>evaluate('document.body?.textContent.includes("이 상태에 해당하는 채널이 없어요")'),'real Premier queue');
  await go(path);
  await waitFor('a[href="/account#kakao-signup"]');
  await click('a[href="/account#kakao-signup"]');
  await waitFor('[data-action=kakao-trial] [name=privacy]');
  await click('[data-action=kakao-trial] [name=privacy]');
  await click('[data-action=kakao-trial] button[type=submit]');
  await waitFor('[data-action=kakao-enroll] [name=social]');
  assert.equal(await has('a[href*="role=reviewer"]'),false);
  for(const name of ['service','privacy','social'])await click('[data-action=kakao-enroll] [name='+name+']');
  await click('[data-action=kakao-enroll] button[type=submit]');
  await until(()=>evaluate('location.pathname==="/business/campaigns/new" && !!document.querySelector(".biz-shell")'),'return to campaign editor');
  assert(await widthFits());
  await waitFor('.biz-empty a[href="/business/brands"]');
  await click('.biz-empty a[href="/business/brands"]');
  await waitFor('.biz-main form input[name=name]');
  await fill('.biz-main form input[name=name]','첫 브랜드');
  await click('.biz-main form > button.btn-primary');
  await until(()=>evaluate('document.querySelector(".biz-main details summary")?.textContent.includes("첫 브랜드")'),'first brand');
  await go('/business/venues');await waitFor('input[name=latitude]');
  for(const [key,value] of Object.entries({name:'가상 매장',address:'가상 주소',region:'서울',latitude:'37.5',longitude:'127.0',hours:'11:00–18:00'}))
    await fill('input[name='+key+']',value);
  await click('.biz-main form > button.btn-primary');
  await until(()=>evaluate('document.querySelector(".biz-main details summary")?.textContent.includes("가상 매장")'),'first venue');
  await go(path);await waitFor('.biz-wizard');
  await fill('select[name=venue_id]',await evaluate('document.querySelector("select[name=venue_id]").options[1].value'));
  await fill('input[name=title]','프리미어 모집 초안');
  await fill('select[name=premierChannel]','blog');
  const next='.biz-actions button.biz-primary[type=button]';
  await click(next);
  for(const [key,value] of Object.entries({offer:'테스트 음식 2인분',benefit:'테스트 제공권',menu:'테스트 메뉴'}))
    await fill('[name='+key+']',value);
  await click(next);
  for(const [i,key] of ['recruit_start','recruit_end','announce_at','experience_start','experience_end','review_due'].entries())
    await fill('input[name='+key+']','2099-01-0'+(i+1)+'T12:00');
  await click(next);
  await fill('textarea[name=mission]','제공 사실과 사진을 포함하세요.');
  await click(next);await waitFor('.biz-preview');
  assert(await has('.biz-actions button[value=review]:disabled'));
  await click('.biz-actions button[value=draft]');
  await until(()=>evaluate('document.querySelector(".biz-main")?.textContent.includes("임시저장했어요.")'),'first draft saved');
  assert(await evaluate('document.querySelector(".biz-main").textContent.includes("프리미어 전용")'));
  await go('/admin/premier');
  await until(()=>evaluate('document.body?.textContent.includes("로그아웃 후 운영자 로그인")'),'switch without leaking admin content');
  assert.equal(await has('.ac-side'),false);
  assert.deepEqual(exceptions,[]);
});
