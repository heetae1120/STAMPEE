import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start, standardCampaign } from './helpers/server.mjs';
import { usage } from '../server/compliance/campaigns.mjs';
import { newestPosts, publicPost } from '../app/data/related.ts';

test('public permalinks remove tracking, reject unsupported links and deduplicate newest first',()=>{
  assert.equal(publicPost('https://blog.naver.com/PostView.naver?logNo=77&blogId=writer&tracking=private'),'https://blog.naver.com/writer/77');
  assert.equal(publicPost('https://youtu.be/123456789ab?si=private'),'https://www.youtube.com/watch?v=123456789ab');
  for (const url of ['javascript:alert(1)','https://instagram.com/direct/inbox','https://blog.naver.com.example.org/a/2','https://youtube.com/shorts/123456789ab/extra'])
    assert.equal(publicPost(url),undefined);
  const posts=[1,3,4,6,2,5,6].map(i=>({submitted:'2026-06-0'+i,url:'https://instagram.com/p/post'+i+'/?tracking='+i}));
  assert.deepEqual(newestPosts(posts).map(p=>p.url),[6,5,4,3].map(i=>'https://www.instagram.com/p/post'+i+'/'));
});

test('detail links only current approved, opted-in reviews of the same venue in submission order',async t=>{
  const ctx=await start(t);
  const {db,request}=ctx;
  await ctx.login({ops:'operator',rookie:'rookie',active:'active',excellent:'excellent'});
  const make=(n,over={})=>standardCampaign({...ctx, request:(who,path,body,...rest)=>
    request(who,path,path.endsWith('/review')?{...body,url:'https://blog.naver.com/author/'+n+'?private=data'}:body,...rest)
  },{title:'매장 방문 '+n,...over},60*(n-1));
  const first=await make(1), second=await make(2), other=await make(3,{venue:'다른 지점'});
  const related=async()=> (await request('guest','/campaigns/'+first.campaign.id)).related;
  const consent=(item,allowed=true)=>db.transaction(tx=>usage({
    tx:{query:tx.query.bind(tx),vault:{},member:{pending:[]}},actor:{id:'rookie'},m:[null,item.review.id],
    b:{scope:'campaign-link',allowed,agree:true,expires:'2099-01-01'}
  }));
  await db.transaction(tx=>tx.query("INSERT INTO members(account_id,role,email,status) VALUES('rookie','reviewer','rookie@example.test','ACTIVE')"));
  const before=await related();
  assert.deepEqual(before.posts,[]);
  assert.deepEqual(before.campaigns.map(x=>x.id),[second.campaign.id,other.campaign.id]);
  assert.equal(before.campaigns[0].reason,'같은 매장');
  await consent(other);
  await consent(second);
  await consent(first);
  const after=await related();
  assert.deepEqual(after.posts.map(x=>x.url),['https://blog.naver.com/author/2','https://blog.naver.com/author/1']);
  assert.doesNotMatch(JSON.stringify(after),/rookie|private|example.test|사진 보완/);
  await consent(second,false);
  assert.deepEqual((await related()).posts.map(x=>x.url),['https://blog.naver.com/author/1']);
});

test('delivery detail ranks the identical product first and omits drafts and the current campaign',async t=>{
  const ctx=await start(t);
  const {request,at}=ctx;
  await ctx.login({ops:'operator'});
  async function publish(title,offering,privateDraft=false) {
    let c=await request('ops','/manage/campaigns',ctx.draft({
      kind:'delivery',category:'electronics',title,offering,offer:'동일한 협찬 혜택',
      delivery:{options:[],method:'택배',expectedAt:at(8),feePayer:'brand'}
    }));
    if (!privateDraft) for (const state of ['pending','approved','scheduled'])
      c=await request('ops','/manage/campaigns/'+c.id+'/state',{state,version:c.version,reason:'제품 연결 검증'});
    return c;
  }
  const source=await publish('보조배터리 모집','QP1000C');
  const match=await publish('보조배터리 다음 회차','qp1000c');
  const other=await publish('대용량 보조배터리','QP2000C');
  await publish('비공개 모집','QP1000C',true);
  const {related}=await request('guest','/campaigns/'+source.id);
  assert.deepEqual(related.campaigns.map(c=>[c.id,c.reason]),[[match.id,'같은 제품'],[other.id,'같은 브랜드']]);
});
