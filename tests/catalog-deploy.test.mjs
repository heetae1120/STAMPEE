import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEnv} from 'node:util';
import {readFile} from 'node:fs/promises';
import {catalogServer,assertCatalog} from '../scripts/catalog-server.mjs';

const defaults=parseEnv(await readFile('deploy/catalog.env.example','utf8'));
const prod={...defaults,RENDER_GIT_BRANCH:'main'};
const dev={...defaults,APP_BASE_URL:'https://dev.stampee.co.kr',RENDER_GIT_BRANCH:'develop'};

test('catalog rejects mixed origins, credentials, signups, payments and pull requests',()=>{
  for(const env of [prod,dev]){
    assert.doesNotThrow(()=>assertCatalog(env));
    for(const patch of [{RENDER_GIT_BRANCH:env===prod?'develop':'main'},{IS_PULL_REQUEST:'true'},
      {APP_BASE_URL:env.APP_BASE_URL+'.example.org'},{PUBLIC_SIGNUP_ENABLED:'true'},
      {PAYMENT_MODE:'MOCK'},{PAYMENT_ENABLED:'true'},{SUPABASE_URL:'unexpected'},
      {DATABASE_URL:'unexpected'},{AUTH_SEND_ENABLED:'true'},{NAVER_MAP_CLIENT_SECRET:'unexpected'}])
      assert.throws(()=>assertCatalog({...env,...patch}));
  }
});

for(const env of [prod,dev]) test('standalone catalog at root on '+env.APP_BASE_URL,async t=>{
  const app=await catalogServer(env);
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const get=(path,options)=>fetch('http://127.0.0.1:'+app.address().port+path,options);
  for(const path of ['/','/experiences/','/experiences/might-pizza/','/experiences/reqm-acone','/experiences/?kind=visit']){
    const res=await get(path);
    assert.equal(res.status,200);
    assert.match(res.headers.get('x-robots-tag'),/noindex/);
    const html=await res.text();
    assert.match(html,/<base href="\/">/);
    assert.doesNotMatch(html,/stampy-auth|\/STAMP[YE]E?\//);
  }
  for(const path of ['/assets/app/main.js','/assets/app/app.css','/assets/venues/might-pizza.webp',
    '/assets/products/reqm-acone.png','/assets/map-config.js','/robots.txt']){
    const res=await get(path);
    assert.equal(res.status,200);
    assert((await res.arrayBuffer()).byteLength>0);
  }
  for(const path of ['/.env','/package.json','/server/config.mjs','/assets/%2e%2e/.git/config','/api/v1/me','/api/v1/dev/session'])
    assert.equal((await get(path)).status,404);
  assert.equal((await get('/api/v1/auth/signup',{method:'POST'})).status,405);
  assert.equal((await (await get('/release.json')).json()).mode,'catalog');
  assert.deepEqual((await (await get('/api/v1/health')).json()).data,{status:'ok',mode:'catalog',database:0});
});

test('root catalog preserves membership guidance, fixed account destinations and contact isolation',async t=>{
  const app=await catalogServer(prod);
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>app.close(resolve)));
  const get=path=>fetch('http://127.0.0.1:'+app.address().port+path,{redirect:'manual'});
  const page=await (await get('/members/')).text();
  assert.match(page,/프리미어 전용 체험단/);
  assert.doesNotMatch(page,/<script|<form|<input/);
  assert.equal((await get('/members/page.mjs')).status,404);
  assert.equal((await get('/members/standby.css')).status,200);
  for(const [route,target] of [['brand','/business/campaigns/new?entry=member'],['premier','/admin/premier']]){
    const res=await get('/members/'+route+'?next=other');
    assert.equal(res.status,303);
    const url='https://stampy-staging.onrender.com'+target+'#';
    assert.equal(res.headers.get('location'),url);
    assert(page.includes(url));
    assert.equal(res.headers.get('referrer-policy'),'no-referrer');
  }
});
