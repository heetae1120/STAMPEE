import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,body} from './helpers/social.mjs';
import {verify} from './helpers/compliance.mjs';
import {approve,directory} from './helpers/commerce.mjs';
import {paymentGateway} from '../server/commerce/gateway.mjs';
import {profile} from './helpers/journey.mjs';
import {pendingPolicies} from '../scripts/kr12-runtime.mjs';
import {signup} from './helpers/identity.mjs';

// Exercise disclosure revision and editor/approver separation on local accounts.
async function prepareSharing(ctx){
  const r=ctx.request,editor=signup(),root='/admin/console/policies';
  await r('ops','/auth/admin-invite',{email:editor.email,role:'CONTENT_MANAGER'});
  await ctx.admin('editor',editor,false);
  for(const topic of ['operator','processing']){
    const draft={topic,revision:0,action:'draft',reason:'격리 검증',content:'가상 정보 제공 기준',reference:'DOC-21'};
    await r('editor',root+'/decisions',draft);
    await r('ops',root+'/decisions',{...draft,revision:1,action:'approve'});
  }
  return async version=>{
    const doc={policy:'sharing',version,title:'신청 정보 제공 안내',body:'가상 안내문 '+version,reason:'내부 검증',impact:'notice',effective:'2020-01-02'};
    await r('editor',root,{...doc,action:'draft'});
    await r('ops',root,{...doc,action:'approve',revision:1,bindDecisions:true});
    await r('ops',root,{...doc,action:'publish',revision:2,bindDecisions:true});
  };
}
for (const [bp,rp] of [['kakao','naver'],['naver','kakao'],['kakao','kakao']]) test('STAMPEE 가입부터 무료 모집·신청·재접속 확인 '+bp+' 브랜드 / '+rp+' 체험단',async t=>{
  const ctx=await fixture(t),{request:r,runtime,db,clock,at,authorize}=ctx;
  runtime.gateway=paymentGateway(db,runtime,{PAYMENT_ENABLED:'false',PAYMENT_MODE:'OFF'});
  assert.equal(runtime.gateway.mode,'OFF');
  runtime.freeRecruitment=true;
  await ctx.admin();
  for (const [who,provider,role] of [['brand',bp,'business'],['reader',rp,'reviewer']]){
    ctx.opts.other=bp===rp&&who==='reader';
    assert.equal(await authorize(who,provider),'/signup');
    await r(who,'/auth/signup',body(provider,role));
    await r(who,'/auth/onboard',{nickname:who,organization:who,region:'서울',categories:['cafe']});
    ctx[who]=await r(who,'/me');
  }
  assert.notEqual(ctx.brand.id,ctx.reader.id);
  await verify(ctx,ctx.brand);
  ctx.location=await directory(ctx);
  const c=await approve(ctx);assert(c.free_recruitment);
  clock.now=new Date(at(2));const path='/business/campaigns/'+c.id;
  await r('brand',path+'/publish-free',{version:c.version});
  assert.equal((await r('reader','/campaigns?state=open'))[0].id,c.id);
  const apps='/campaigns/'+c.id+'/applications';
  const payload={channel:'blog',channelUrl:'https://example.test/reader',message:'신청',plan:'리뷰',availability:'주말',agree:true};
  runtime.publicSocial=true;
  const detail='/campaigns/'+c.id;
  assert((await r('reader',detail)).applicationBlock);
  assert.equal((await r('reader',apps,{...payload,share:true},409)).code,'SHARING_CHANGED');
  const publish=await prepareSharing(ctx);
  await publish('release-1');
  const first=(await r('reader',detail)).sharing;
  assert.equal(first.recipient,c.details.brand);
  assert.equal((await r('reader',apps,payload,422)).code,'SHARING_REQUIRED');
  await publish('release-2');
  assert.equal((await r('reader',apps,{...payload,share:true,sharingReceipt:first.receipt},409)).code,'SHARING_CHANGED');
  const current=(await r('reader',detail)).sharing;
  assert.equal(current.version,'release-2');
  assert.equal((await db.query('SELECT count(*)::int n FROM applications')).rows[0].n,0);
  Object.assign(payload,{share:true,sharingReceipt:current.receipt});
  const pending=await pendingPolicies(db,{});
  assert(!pending.includes('sharing')&&pending.length===7);
  let a;
  if(bp===rp){
    const phone=await profile(t,ctx,'guest12',390);
    // Hand off the synthetic session between two clients of this loopback server only.
    await phone.cdp('Network.setCookies',{cookies:Object.entries(ctx.cookies.reader)
      .filter(([,value])=>value).map(([name,value])=>({name,value,url:ctx.origin+'/',httpOnly:true}))});
    await phone.open('/experiences/'+c.id);
    await phone.has('#application-form [name=share]');
    await phone.text('가상 안내문 release-2');
    await phone.fields({channel:'blog',channelUrl:payload.channelUrl,message:'신청',plan:'리뷰',availability:'주말',agree:true},'#application-form');
    assert(await phone.js("document.querySelector('input[name=share]').validity.valueMissing"));
    await phone.click('#application-form input[name=share]');
    await phone.choose('신청 제출');
    await phone.has('a[href*="/my/experiences/"]');
    a=(await db.query('SELECT id FROM applications')).rows[0];
    assert.deepEqual(phone.exceptions,[]);
  }else a=await r('reader',apps,payload);
  const evidence=await db.query("SELECT changes FROM audit_events WHERE action='application.apply' AND target=$1",[a.id]);
  assert.equal(evidence.rowCount,1);
  assert.deepEqual(evidence.rows[0].changes.sharing,{policy:'sharing',version:'release-2',accepted:true,receipt:current.receipt});
  await r('reader',apps,payload,409);
  ctx.opts.other=false;
  assert.equal(await authorize('returningBrand',bp),'/business');
  ctx.opts.other=bp===rp;
  assert.equal(await authorize('returningReader',rp),'/my');
  assert.equal((await r('returningReader','/me')).id,ctx.reader.id);
  assert.equal((await r('returningBrand','/me')).id,ctx.brand.id);
  const rows=(await r('returningBrand',path)).applicants;
  assert.equal(rows.length,1);assert.equal(rows[0].id,a.id);
  assert(!('channel_url' in rows[0])&&!('message' in rows[0]));
  for(const table of ['commerce_versions','commerce_quotes','sale_orders','sale_rights','sale_payments','sale_events','simulated_pg'])assert.equal((await db.query('select count(*)::int n from '+table)).rows[0].n,0);
});
