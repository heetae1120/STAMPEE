import {test} from 'node:test';
import assert from 'node:assert/strict';
import {body,fixture} from './helpers/social.mjs';
import {randomUUID} from 'node:crypto';
import {authentication} from '../server/auth/index.mjs';
import {chromium,until} from './helpers/chromium.mjs';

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
