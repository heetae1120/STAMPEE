import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {config} from '../server/config.mjs';
import {adapters} from '../server/providers.mjs';
import {perimeter} from '../server/security.mjs';
import {build} from 'esbuild';
const prod={APP_ENV:'production',DATABASE_URL:'postgres://db.invalid/postgres',APP_BASE_URL:'https://app.invalid'};
test('runtime isolation, missing settings and provider contracts',async()=>{
  for(const override of [{APP_ENV:'demo'},{DATABASE_URL:''},{DATABASE_SSL_MODE:'disable'},
    {TOSS_SECRET_KEY:'test_sk_'},{PAYMENT_PROVIDER:'mock'},{AUTH_PROVIDER:'mock'},{STORAGE_PROVIDER:'local'},
    {EMAIL_PROVIDER:'outbox'},{APP_BASE_URL:'http://app.invalid'},{DATABASE_URL:'postgres://db.invalid/postgres?sslmode=disable'}])
    assert.throws(()=>config({...prod,...override}));
  assert.throws(()=>config({APP_ENV:'test',DATABASE_URL:'postgres://127.0.0.1/stampy_development'}));
  assert.throws(()=>config({...prod,APP_ENV:'staging',TOSS_CLIENT_KEY:'live_ck_'}));
  assert.equal(config({APP_ENV:'test'}).location,'memory://');
  const live=adapters(config(prod));
  await assert.rejects(live.auth.verifySession());
  await assert.rejects(live.email.send());
  await assert.rejects(live.storage.get());
  const mock=adapters(config({APP_ENV:'test',PAYMENT_PROVIDER:'mock'}));
  for(const method of Object.keys(live.payment)){
    await assert.rejects(live.payment[method]());
    const result=await mock.payment[method]({orderId:'sample'});
    assert(result.mock&&!result.verified);
  }
});
test('public image and private report ACL, expiry, MIME, path and deletion',async t=>{
  const root=await mkdtemp(join(tmpdir(),'stampy-objects-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const {storage:s}=adapters(config({STORAGE_PROVIDER:'local'}),root);
  const a={id:'owner'},b={id:'other'},pdf=Buffer.from('%PDF-1.4');
  const id=await s.put(a,'report','application/pdf',pdf);
  await assert.rejects(s.get(b,id));await assert.rejects(s.sign(b,id));
  assert.deepEqual(await s.get({id:'admin',permissions:['storage.manage']},id),pdf);
  const signed=await s.sign(a,id,1);
  assert.deepEqual(await s.download(signed),pdf);
  await assert.rejects(s.download(signed.replace('expires=','expires=0&x=')));
  await assert.rejects(s.put(a,'campaign','image/png',pdf));
  await assert.rejects(s.put(a,'campaign','image/png',Buffer.alloc(8388609)));
  await assert.rejects(s.get(a,'../foo'));await assert.rejects(s.remove(b,id));
  await s.remove(a,id);await assert.rejects(s.get(a,id));
  const png=await readFile('assets/'+(await readdir('assets',{recursive:true})).find(n=>n.endsWith('.png')));
  const publicId=await s.put(a,'logo','image/png',png);
  assert.deepEqual(await s.get(null,publicId),png);
});
test('rate limit and secure headers',()=>{
  const gate=perimeter(config(prod)),headers={};
  const send=()=>gate({headers:{host:'app.invalid'},socket:{remoteAddress:'test'}},{setHeader:(n,v)=>headers[n]=v},new URL(prod.APP_BASE_URL+'/api/v1/health'));
  for(let i=0;i<300;i++)send();
  assert.throws(send,{status:429});assert(headers['Strict-Transport-Security']);
});
test('map loader fails safely for no key, network failure and auth rejection without network',async t=>{
  t.after(()=>{delete global.window;delete global.document});
  const {outputFiles}=await build({entryPoints:['app/map/naverSdk.ts'],bundle:true,format:'esm',write:false});
  for(const problem of ['no-key','load-failed','auth-failed']){
    global.window={STAMPY_MAP_CONFIG:{naverKeyId:problem==='no-key'?'':'mock'}};
    global.document={createElement:()=>({}),head:{appendChild(el){
      if(problem==='load-failed')return el.onerror();
      window.navermap_authFailure();window.naver={maps:{Map:class {}}};el.onload();window.__stampyNaverReady();
    }}};
    const sdk=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64')+'#'+problem);
    await assert.rejects(sdk.loadNaverMaps(),{problem});
  }
});
