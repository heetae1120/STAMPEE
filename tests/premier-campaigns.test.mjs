import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from './helpers/server.mjs';

test('Premier campaign drafts, discovery and application authorization stay bound to the approved channel',async t=>{
  const {at,clock,draft,login,request,errors}=await start(t);
  await login({ops:'operator',brand:'active-business',reviewer:'rookie',other:'active'});
  const brand=await request('brand','/business/directory/brands',{name:'테스트 브랜드',category:'cafe'});
  const base='/business/campaigns';
  const body=draft({brand_id:brand.id,kind:'editorial',premierChannel:'blog'});
  await request('brand',base,{...body,premierChannel:'youtube'},422);
  await request('brand',base,{...body,premierChannel:'shortform',channels:['shortform']},422);
  let c=await request('brand',base,body);
  const path=base+'/'+c.id;
  assert.equal(c.details.premierChannel,'blog');
  const edit=premierChannel=>request('brand',path,{...body,premierChannel,version:c.version},200,'PATCH');
  c=await edit('instagram');
  assert.equal(c.details.premierChannel,'instagram');
  c=await edit(undefined);
  assert.equal(c.details.premierChannel,'instagram');
  c=await edit('');
  assert.equal(Object.hasOwn(c.details,'premierChannel'),false);
  c=await edit('blog');
  const clone=await request('brand',path+'/clone',{title:'복제 테스트',recruit_start:at(10)});
  assert.equal(clone.details.premierChannel,'blog');
  const normal=await request('brand',base,{...body,premierChannel:''});
  for(let row of [c,normal]){
    for(const state of ['pending','approved','scheduled']){
      row=await request('ops','/manage/campaigns/'+row.id+'/state',{version:row.version,state,reason:'검증'});
    }
  }
  clock.now=new Date(at(2));
  const contains=async (query,id=c.id)=>(await request('guest','/campaigns?'+query)).some(item=>item.id===id);
  for(const query of ['premier=all','premier=blog&channel=blog','eligibility=specified'])assert.ok(await contains(query));
  for(const query of ['premier=instagram','premier=youtube','premier=blog&channel=instagram','eligibility=newcomer'])assert.ok(!await contains(query));
  assert.ok(!await contains('premier=all',normal.id));
  assert.ok(await contains('eligibility=newcomer',normal.id));
  const url='https://blog.naver.com/test_reviewer';
  const profile=await request('reviewer','/reviewer/profile');
  const saved=await request('reviewer','/reviewer/profile',{...profile,links:[{type:'blog',name:'테스트',url}]},200,'PATCH');
  const entry=await request('reviewer','/reviewer/membership/premier',{url,channel:'blog'});
  const apply=(id,status,over={},who='reviewer')=>request(who,'/campaigns/'+id+'/applications',{
    channel:'blog',channelUrl:url,message:'참여',plan:'체험 소개',agree:true,...over
  },status);
  assert.equal((await apply(c.id,403,{premier:true})).code,'PREMIER_REQUIRED');
  await request('ops','/admin/reviewer-premier/'+entry.id,{status:'approved',verified:true,reason:'확인'},200,'PATCH');
  const info=await request('reviewer','/reviewer/membership');
  assert.equal(info.premier[0].status,'approved');
  assert.equal((await apply(c.id,403,{channel:'instagram'})).code,'PREMIER_REQUIRED');
  assert.equal((await apply(c.id,403,{channelUrl:'https://blog.naver.com/other_user'})).code,'PREMIER_REQUIRED');
  assert.equal((await apply(c.id,403,{},'other')).code,'PREMIER_REQUIRED');
  assert.equal((await apply(c.id,200,{channelUrl:'https://m.blog.naver.com/test_reviewer/'})).channel_url,url);
  await request('reviewer','/reviewer/profile',{...saved,links:[]},200,'PATCH');
  assert.equal((await apply(c.id,403)).code,'PREMIER_REQUIRED');
  assert.equal((await apply(normal.id,200,{channelUrl:'https://example.test/ordinary'})).channel_url,'https://example.test/ordinary');
  assert.deepEqual(errors,[]);
});
