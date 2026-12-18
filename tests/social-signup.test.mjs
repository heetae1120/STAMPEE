import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import {authentication} from '../server/auth/index.mjs';
import {lab} from './helpers/identity.mjs';
import {chromium,until} from './helpers/chromium.mjs';

// A loopback OAuth issuer that redirects the browser through the real callback.
// No external connections, personal attributes or provider passwords.
async function fixture(t){
  const codes=new Map(),tokens=new Map();
  const opts={denied:false,other:false};
  let app;
  const provider=createServer(async(req,res)=>{
    const fail=()=>{res.writeHead(400);res.end()};
    const json=body=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(body))};
    const url=new URL(req.url,'http://127.0.0.1');
    const p=url.searchParams;
    if(url.pathname.endsWith('/authorize')){
      const name=p.get('client_id'),state=p.get('state'),redirect=p.get('redirect_uri');
      if(!['kakao','naver'].includes(name)||!state||!app||redirect!==app.origin+'/api/v1/auth/callback/'+name||
          p.get('code_challenge_method')!=='S256')return fail();
      const cb=new URL(redirect);
      cb.searchParams.set('state',state);
      if(opts.denied)cb.searchParams.set('error','access_denied');
      else{
        const code=randomUUID();
        codes.set(code,{name,state,redirect,challenge:p.get('code_challenge'),other:opts.other});
        cb.searchParams.set('code',code);
      }
      res.writeHead(302,{location:cb.href});return res.end();
    }
    if(req.method==='POST'&&url.pathname.endsWith('/token')){
      let data='';
      for await(const chunk of req)data+=chunk;
      const form=new URLSearchParams(data),code=form.get('code');
      const flow=codes.get(code);
      codes.delete(code);
      if(!flow||form.get('client_id')!==flow.name||form.get('redirect_uri')!==flow.redirect||
          (flow.name==='naver'&&form.get('state')!==flow.state)||
          createHash('sha256').update(form.get('code_verifier')||'').digest('base64url')!==flow.challenge)
        return fail();
      const access_token=randomUUID();
      tokens.set(access_token,flow);
      return json({access_token,token_type:'Bearer',expires_in:600});
    }
    const token=req.headers.authorization?.split(' ')[1],flow=tokens.get(token);
    tokens.delete(token);
    if(!flow||url.pathname!=='/'+flow.name)return fail();
    if(flow.name==='naver')return json({resultcode:'00',response:{id:flow.other?'another_member':'naver_member'}});
    if(req.method!=='GET'||p.size!==1||p.get('property_keys')!=='["has_signed_up"]')return fail();
    // Adjacent Kakao Long subjects that would collide if parsed as JS Numbers.
    return json(opts.kakaoProfile??{id:JSON.rawJSON(flow.other?'9007199254740992':'9007199254740993')});
  });
  await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
  t.after(()=>provider.close());
  const origin='http://127.0.0.1:'+provider.address().port;
  app=await lab(t,origin);
  async function authorize(who,name,extra={}){
    const {url}=await app.request(who,'/auth/social',{provider:name,...extra});
    assert.equal(new URL(url).origin,origin);
    const kakao=name==='kakao';
    assert.equal(new URL(url).searchParams.get(kakao?'prompt':'auth_type'),
      extra.reauth?(kakao?'login':'reauthenticate'):null);
    const res=await fetch(url,{redirect:'manual'});
    assert.equal(res.status,302);
    const cb=new URL(res.headers.get('location'));
    const response=await app.raw(who,'/auth/callback/'+name+cb.search);
    assert.equal(response.status,303);
    return response.headers.get('location');
  }
  async function denied(who,path,data){
    const response=await app.raw(who,path,data);
    assert([400,401,403,409,422].includes(response.status),path+' should reject with a client error, received '+response.status);
    await response.body.cancel();
  }
  return {...app,opts,authorize,denied};
}

const body=(provider,role)=>({social:true,socialOnly:true,provider,role,service:true,privacy:true,marketing:false,version:'test-09b'});
for(const provider of ['kakao','naver'])for(const [role,home] of [['reviewer','/my'],['business','/business']]){
  test(provider+' '+role+' social signup binds only the verified subject, records consent and requires fresh matching reauthentication',async t=>{
    const {authorize,opts,request,denied,db}=await fixture(t);
    const signup=body(provider,role);
    const status=()=>request('member','/auth/status');
    await denied('member','/auth/signup',signup);
    opts.denied=true;
    assert.equal(await authorize('member',provider),'/login?social=cancelled');
    assert.equal((await status()).pending,undefined);
    opts.denied=false;
    assert.equal(await authorize('member',provider),'/signup');
    assert.equal((await status()).pending,provider);
    await request('member','/auth/social-cancel',{});
    assert.equal((await status()).pending,undefined);
    assert.equal((await db.query('SELECT 1 FROM oauth_flows')).rowCount,0);
    await denied('member','/auth/signup',signup);
    assert.equal(await authorize('member',provider),'/signup');
    await denied('guest','/auth/signup',signup);
    await denied('member','/auth/signup',{...signup,provider:provider==='kakao'?'naver':'kakao'});
    await denied('member','/auth/signup',{...signup,role:'admin'});
    await denied('member','/auth/signup',{...signup,privacy:false});
    assert.equal((await db.query('SELECT 1 FROM members')).rowCount,0);
    assert.equal((await status()).socialSignupEnabled,true);
    await request('member','/auth/signup',signup);
    const {user}=await status();
    assert.equal(user.role,role);
    assert.equal(user.socialOnly,true);
    assert.equal(user.ready,false);
    await request('member','/auth/onboard',{nickname:'소셜회원',organization:'가입 검수',region:'서울'});
    const account=await request('member','/auth/account');
    assert.equal(account.email,null);
    assert.equal(account.history.find(x=>x.policy==='marketing').accepted,false);
    assert.deepEqual(account.social,[{provider}]);
    assert.deepEqual((await db.query('SELECT provider,subject FROM social_identities WHERE account_id=$1',[user.id])).rows,
      [{provider,subject:provider==='kakao'?'9007199254740993':'naver_member'}]);
    assert.equal((await db.query('SELECT 1 FROM members WHERE email IS NULL AND verified_at IS NULL AND social_verified_at IS NOT NULL')).rowCount,1);
    assert.equal((await db.query('SELECT 1 FROM auth_links')).rowCount,0);
    await denied('member','/auth/unlink',{provider});
    await denied('member','/auth/social',{provider,link:true});
    await denied('member','/auth/password',{password:randomUUID()});
    await request('member','/auth/logout',{});
    assert.equal(await authorize('member',provider),home);
    assert.equal((await status()).user.id,user.id);
    assert.equal((await db.query('SELECT 1 FROM members')).rowCount,1);
    await denied('member','/privacy/export',{});
    await denied('member','/auth/withdraw',{confirm:true});
    opts.other=true;
    assert.match(await authorize('member',provider,{reauth:true}),/^\/(login|account)\?social=error$/);
    assert.equal((await status()).user.id,user.id);
    await denied('member','/auth/withdraw',{confirm:true});
    opts.other=false;
    assert.equal(await authorize('member',provider,{reauth:true}),'/account?reauth=1');
    assert.equal((await status()).user.recentSocialAuth,true);
    assert.equal((await request('member','/privacy/export',{})).account.email,null);
    await db.exec("UPDATE login_sessions SET social_reauth_at=now()-interval '6 minutes'");
    await denied('member','/auth/withdraw',{confirm:true});
    assert.equal(await authorize('member',provider,{reauth:true}),'/account?reauth=1');
    const result=await request('member','/auth/withdraw',{confirm:true});
    assert.equal(result.status,role==='business'?'WITHDRAWAL_PENDING':'WITHDRAWN');
    assert.equal((await status()).user,null);
  });
}

test('kakao social signup binds only eligible accounts with a positive signed Long id',async t=>{
  const {authorize,opts,request,db}=await fixture(t);
  for(const profile of [{id:42,has_signed_up:false},{id:42,has_signed_up:'true'},{},{id:0},{id:-1},{id:1.5},
    {id:'9007199254740993'},{id:JSON.rawJSON('9223372036854775808')}]){
    opts.kakaoProfile=profile;
    assert.equal(await authorize('member','kakao'),'/login?social=error',JSON.stringify(profile));
    assert.equal((await request('member','/auth/status')).pending,undefined);
  }
  assert.equal((await db.query('SELECT 1 FROM oauth_flows')).rowCount,0);
  assert.equal((await db.query('SELECT 1 FROM members')).rowCount,0);
  opts.kakaoProfile={id:JSON.rawJSON('9223372036854775807'),has_signed_up:true};
  assert.equal(await authorize('member','kakao'),'/signup');
  assert.deepEqual((await db.query('SELECT subject FROM oauth_flows')).rows,[{subject:'9223372036854775807'}]);
});

test('Disabling social sign-in removes social-only sessions and preserves password access',async t=>{
  const {authorize,request,member,db,runtime}=await fixture(t);
  await member('email');
  await authorize('social','kakao');
  await request('social','/auth/signup',body('kakao','reviewer'));
  const status=async who=>(await request(who,'/auth/status')).user;
  assert((await status('social')).socialOnly);
  await authentication(db,runtime);
  assert.equal(await status('social'),null);
  assert.equal((await status('email')).socialOnly,false);
  assert.equal((await db.query('SELECT 1 FROM social_identities')).rowCount,1);
});

test('Chromium follows provider → role → consent → onboarding and confirms sensitive actions with OAuth',async t=>{
  const {origin,opts}=await fixture(t);
  const browser=await chromium(t,null,{origin});
  const {cdp,click,waitFor,has,evaluate,fill,widthFits}=browser;
  const visit=async (path,selector)=>{
    await cdp('Page.navigate',{url:origin+path});
    await until(()=>evaluate('location.pathname==='+JSON.stringify(path)),'navigation');
    await waitFor(selector);
  };
  const start='[data-provider=kakao] button[type=submit]';
  const kakaoImage=()=>until(()=>evaluate(`(()=>{
    const img=document.querySelector('${start} img');
    return img?.complete&&img.naturalWidth>0&&img.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
      img.currentSrc===location.origin+'/assets/auth/kakao-login.svg'&&img.alt==='카카오 로그인';
  })()`),'Kakao login image');
  await cdp('Emulation.setDeviceMetricsOverride',{width:320,height:690,deviceScaleFactor:1,mobile:true});
  await visit('/admin-login','[data-action=login]');
  assert.equal(await has('[data-provider]'),false);
  await visit('/login',start);
  await kakaoImage();
  opts.denied=true;
  await click(start);
  await waitFor('.social-notice');
  assert.equal(await evaluate("location.search"),'?social=cancelled');
  opts.denied=false;
  await click(start);
  await waitFor('[data-action=social-cancel]');
  await click('[data-action=social-cancel] button');
  await waitFor('.auth-box:has(.signup-options) [data-provider=kakao] button');
  await kakaoImage();
  await click(start);
  await waitFor('.social-pending');
  await click('.signup-options a[href$=reviewer]');
  await waitFor('[data-action=signup] [name=social]');
  assert.equal(await has('[data-action=signup] input[type=password],[data-action=signup] input[type=email]'),false);
  assert.equal(await evaluate('document.querySelector("[name=marketing]").checked'),false);
  assert(await widthFits());
  for(const field of ['social','service','privacy'])await click('[data-action=signup] [name='+field+']');
  await click('[data-action=signup] button[type=submit]');
  await waitFor('[data-action=onboard]');
  await fill('[name=nickname]','검수회원');
  await click('[data-action=onboard] button[type=submit]');
  await until(()=>evaluate("location.pathname==='/my'"),'reviewer welcome');
  await visit('/account','#social-security button');
  assert.equal(await has('[data-action=email],[data-action=password],[data-action=team],[data-action=unlink]'),false);
  assert.equal(await has('[data-action=withdraw]'),false);
  opts.denied=true;
  await click('#social-security button');
  await until(()=>evaluate("location.pathname==='/account'&&location.search==='?social=cancelled'"),'cancelled reauthentication');
  await waitFor('#social-security button');
  assert.equal(await has('[data-action=withdraw]'),false);
  opts.denied=false;
  await click('#social-security button');
  await waitFor('[data-action=withdraw]');
  assert.equal(await has('[data-action=withdraw] input[type=password]'),false);
  assert(await widthFits());
  assert.deepEqual(browser.exceptions,[]);
});
