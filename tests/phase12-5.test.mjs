import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from './helpers/server.mjs';

test('home decor is a distinct, moderated category and counts only open records', async t=>{
  const ctx=await start(t);
  await ctx.login({ops:'operator'});
  const path='/manage/campaigns';
  let home=await ctx.request('ops',path,ctx.draft({category:'home',title:'정원 검증'}));
  const visible=async()=> (await ctx.request('anon','/campaigns?category=home&state=open')).map(c=>c.id);
  assert.deepEqual(await visible(),[]);
  for(const state of ['pending','approved','scheduled']){
    home=await ctx.request('ops',path+'/'+home.id+'/state',{state,version:home.version,reason:'정원 검증'});
  }
  assert.deepEqual(await visible(),[]);
  ctx.clock.now=new Date(ctx.at(2));
  assert.deepEqual(await visible(),[home.id]);
  assert(!(await ctx.request('anon','/campaigns?category=living')).some(c=>c.id===home.id));
  ctx.clock.now=new Date(ctx.at(500));
  assert.deepEqual(await visible(),[]);
});

test('hosted entry loads the identity gate without a second round trip',async()=>{
  const {readFile}=await import('node:fs/promises');
  const entry=await readFile('dist/assets/app/main.js','utf8');
  assert.match(entry,/stampy-auth/);
  assert.doesNotMatch(entry,/import\(["']\.\/chunks\/Gate-/);
  assert.doesNotMatch(await readFile('assets/app/main.js','utf8'),/stampy-auth|auth\/signup/);
});
