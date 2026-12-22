import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {journey} from '../scripts/journey.mjs';
import {profile} from './helpers/journey.mjs';
import {postgres} from '../server/postgres.mjs';
import {config} from '../server/config.mjs';
import {paymentGateway} from '../server/commerce/gateway.mjs';

const profilePath='/my/profile';
const selector='form:has([name=bio])';
async function view(person){
  await person.open(profilePath);
  await person.has(selector);
}
async function verify(person,expected){
  for(const [key,value] of Object.entries(expected))
    assert.equal(await person.value('[name="'+key+'"]'),value,key);
}
async function save(person,fields){
  await person.fields(fields,selector);
  await person.choose('프로필 저장');
  await person.text('저장했어요.');
  await person.check('document.querySelector("[name=bio]")?.defaultValue==='+JSON.stringify(fields.bio),'fresh profile');
}
// This client is only used to check authorization and error responses, never to create account data.
async function checkRequest(person,path,options={}){
  return person.js(`fetch('/api/v1/'+${JSON.stringify(path)},${JSON.stringify(options)}).then(async r=>{
    const json=await r.json();
    return [r.status,json.error?.code??null,r.headers.get('cache-control')];
  })`);
}

test('Email membership · separate Chromium processes, session scope, concurrent edits and cold restart',async t=>{
  const env=await journey({qa:true,members:true});
  const runtime=config(env.env);
  let db;
  t.after(async()=>{await db?.close();await env.dispose()});
  env.build();
  await env.start();
  db=postgres(runtime);
  const scalar=async sql=>Object.values((await db.query(sql)).rows[0])[0];
  assert.equal(await scalar('SELECT count(*)::int FROM accounts'),0);
  assert.equal(paymentGateway(db,runtime,env.env).mode,'OFF');
  assert.throws(()=>config({...env.env,PAYMENT_PROVIDER:'mock',PAYMENT_ENABLED:'true',PAYMENT_MODE:'MOCK'}));
  assert.throws(()=>config({...env.env,SUPABASE_AUTH_URL:'https://example.invalid'}));
  assert.equal((await fetch(env.origin+'/.stampy-local/members/start.html')).status,404);
  assert.equal((await fetch(env.origin+'/'+env.dir+'/start.html')).status,404);
  assert.equal((await fetch(env.origin+'/api/v1/dev/identities')).status,404);
  const password=randomUUID();
  const [desktop,mobile,other]=await Promise.all([
    profile(t,env,'reader',1440,password),profile(t,env,'reader',375,password),profile(t,env,'another',390)
  ]);
  const browsers=[desktop,mobile,other];
  const original={nickname:'지도 수집가',region:'가상구',bio:'작은 전시를 기록합니다'};
  const updated={nickname:'여행 수집가',region:'가상동',bio:'다른 기기에서 저장한 기록'};
  await desktop.open('/signup');
  await desktop.has('meta[name=stampy-members]');
  await desktop.js(`localStorage.setItem('stampy.demo.v1',JSON.stringify({nickname:'데모보존',role:'admin'}))`);
  await desktop.signup(false,'첫 기록');
  await view(desktop);
  assert.equal(await desktop.value('[name=bio]'),'');
  await save(desktop,original);
  await verify(desktop,original);
  assert(await desktop.js(`JSON.parse(localStorage.getItem('stampy.demo.v1')).nickname==='데모보존'`));
  assert.equal(await scalar("SELECT count(*)::int FROM accounts WHERE nickname='데모보존'"),0);
  assert.equal(await scalar("SELECT count(*)::int FROM auth.users WHERE encrypted_password LIKE '$2%'"),1);
  await mobile.cdp('Page.navigate',{url:env.origin+profilePath});
  await mobile.check("location.pathname==='/login' && !!document.querySelector('[data-action=login]')",'private route requires login');
  await mobile.login();
  await mobile.has('.rv-profile');
  await view(mobile);
  await verify(mobile,original);
  await mobile.sweep('profile',selector+' .btn-primary');
  assert(await mobile.js("localStorage.length===0&&!document.cookie.includes('stampy_')"));
  assert.equal(await scalar('SELECT count(DISTINCT digest)::int FROM login_sessions'),2);
  await save(mobile,updated);
  await desktop.fields({bio:'오래된 화면'},selector);
  await desktop.choose('프로필 저장');
  await desktop.text('다른 화면에서 프로필을 수정했어요.');
  await desktop.choose('최신 프로필 다시 불러오기');
  await desktop.check('document.querySelector("[name=bio]")?.value==='+JSON.stringify(updated.bio),'reload after stale edit');
  await verify(desktop,updated);

  await other.signup(false,'독립 계정');
  await view(other);
  await verify(other,{nickname:'독립 계정',bio:''});
  const owner=await scalar("SELECT account_id FROM members WHERE email='reader@stampy.test'");
  const path='reviewer/profile';
  assert.deepEqual(await checkRequest(other,path+'?account_id='+owner),[403,'PROFILE_SCOPE','no-store']);
  const patch={method:'PATCH',headers:{'content-type':'application/json','X-Stampy':'1'},body:JSON.stringify({account_id:owner,bio:'타인 변경'})};
  assert.deepEqual(await checkRequest(other,path,patch),[403,'PROFILE_SCOPE','no-store']);
  assert.deepEqual(await checkRequest(other,path,{...patch,headers:{'content-type':'application/json'}}),[403,'CSRF','no-store']);
  assert.deepEqual(await checkRequest(other,path,{...patch,body:'{'}),[400,'INVALID_JSON','no-store']);
  await save(other,{bio:'내 소개만 저장'});
  await desktop.logout();
  assert.deepEqual(await checkRequest(desktop,path),[401,'AUTH_REQUIRED','no-store']);
  await view(mobile);
  await verify(mobile,updated);
  await Promise.all(browsers.map(person=>person.park()));
  await db.close();db=null;
  await env.stop();
  await env.start();
  db=postgres(runtime);
  assert.equal(await scalar('SELECT count(*)::int FROM members'),2);
  assert.equal(await scalar('SELECT count(*)::int FROM auth.users'),2);
  await desktop.login();
  await desktop.has('.rv-profile');
  await view(desktop);
  await verify(desktop,updated);
  await view(other);
  await verify(other,{nickname:'독립 계정',bio:'내 소개만 저장'});
  await view(mobile);
  await verify(mobile,updated);
  await desktop.open('/account');
  await desktop.submit('logout-all');
  await desktop.has('[data-action=login]');
  await mobile.cdp('Page.navigate',{url:env.origin+profilePath});
  await mobile.check("location.pathname==='/login' && !!document.querySelector('[data-action=login]')",'private route requires login');
  await view(other);
  await verify(other,{nickname:'독립 계정',bio:'내 소개만 저장'});
  await Promise.all(browsers.map(person=>person.park()));
  for(const person of browsers)assert.deepEqual(person.exceptions,[]);
  assert.deepEqual(desktop.errors,['409 /api/v1/reviewer/profile','401 /api/v1/reviewer/profile']);
  assert.deepEqual(mobile.errors,[]);
  assert.deepEqual(other.errors,[403,403,403,400].map(code=>code+' /api/v1/reviewer/profile'));
});

test('Brand owner · encrypted profile from another browser, stale form and organization isolation',async t=>{
  const env=await journey({qa:true,members:true});
  let db;
  t.after(async()=>{await db?.close();await env.dispose()});
  env.build();
  await env.start();
  db=postgres(config(env.env));
  const password=randomUUID();
  const [mobile,desktop,other]=await Promise.all([profile(t,env,'studio',390,password),
    profile(t,env,'studio',1440,password),profile(t,env,'shop',375)]);
  const loaded=async(person,description)=>{
    await person.check('document.querySelector("[name=description]:not(meta)")?.defaultValue==='+JSON.stringify(description),'stored description');
  };
  const viewAccount=async person=>{
    await person.open('/account');
    await person.has('[data-action=brand-profile]');
  };
  await mobile.signup(true,'첫 담당');
  await viewAccount(mobile);
  await mobile.submit('brand-profile',{organization:'가상 문구점',description:'절판 지도 전시'});
  await loaded(mobile,'절판 지도 전시');
  await desktop.login();
  await desktop.has('.biz-environment');
  await viewAccount(desktop);
  await loaded(desktop,'절판 지도 전시');
  await desktop.submit('brand-profile',{description:'첫 전시 연장'});
  await loaded(desktop,'첫 전시 연장');
  await mobile.submit('brand-profile',{description:'오래된 설명'});
  await mobile.text('다른 화면에서 브랜드 정보를 수정했어요.');
  await mobile.choose('최신 정보 다시 불러오기','a');
  await loaded(mobile,'첫 전시 연장');
  await other.signup(true,'다른 담당');
  await viewAccount(other);
  await loaded(other,'');
  assert.equal(await other.js("document.body.textContent.includes('가상 문구점')"),false);
  assert.equal((await db.query("SELECT count(*)::int n FROM brand_profiles WHERE sealed NOT LIKE '%첫 전시 연장%'")).rows[0].n,1);
  const {rows:[target]}=await db.query('SELECT organization_id,revision FROM brand_profiles');
  // Even a valid revision from another organization cannot authorize a write.
  const cross={method:'POST',headers:{'content-type':'application/json','X-Stampy':'1'},
    body:JSON.stringify({...target,nickname:'다른 담당',organization:'다른 상점',description:'잘못된 조직'})};
  assert.deepEqual(await checkRequest(other,'auth/brand-profile',cross),[409,'PROFILE_CHANGED','no-store']);
  const own=await other.js(`fetch('/api/v1/auth/account?organization_id='+${JSON.stringify(target.organization_id)})
    .then(r=>r.json()).then(({data})=>data.brand.description??'')`);
  assert.equal(own,'');
  await other.submit('brand-profile',{organization:'별도 상점',description:'새 지도 수집'});
  await loaded(other,'새 지도 수집');
  const people=[mobile,desktop,other];
  await Promise.all(people.map(b=>b.park()));
  await db.close();db=null;
  await env.stop();await env.start();
  db=postgres(config(env.env));
  assert.equal((await db.query('SELECT count(*)::int n FROM brand_profiles')).rows[0].n,2);
  for(const person of people){
    await viewAccount(person);
    await loaded(person,person===other?'새 지도 수집':'첫 전시 연장');
  }
  // Timeout is server authoritative even if a client still holds a cookie.
  await db.query("UPDATE login_sessions SET expires_at=now()-interval '1 second' WHERE organization_id=$1",[target.organization_id]);
  assert.deepEqual(await checkRequest(desktop,'auth/account'),[401,'AUTH_REQUIRED','no-store']);
  assert.deepEqual(await checkRequest(mobile,'auth/account'),[401,'AUTH_REQUIRED','no-store']);
  await desktop.login();await desktop.has('.biz-environment');
  await viewAccount(desktop);await loaded(desktop,'첫 전시 연장');
  assert.deepEqual(await checkRequest(other,'auth/account'),[200,null,'no-store']);
  await Promise.all(people.map(b=>b.park()));
  assert.deepEqual(mobile.errors,['409 /api/v1/auth/brand-profile','401 /api/v1/auth/account']);
  assert.deepEqual(desktop.errors,['401 /api/v1/auth/account']);
  assert.deepEqual(other.errors,['409 /api/v1/auth/brand-profile']);
  assert.deepEqual([...mobile.exceptions,...desktop.exceptions,...other.exceptions],[]);
});
