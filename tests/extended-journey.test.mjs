import {createOrder} from '../server/commerce/orders.mjs';
import {journeyTarget} from '../server/journey.mjs';
import {lab} from './helpers/identity.mjs';
import {chromium,until} from './helpers/chromium.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,desk,shop,approve,prepare,offer} from './helpers/commerce.mjs';
import {review} from './helpers/compliance.mjs';

const request={channel:'blog',channelUrl:'https://example.test/blog',message:'가상 체험',plan:'기록',availability:'주말',agree:true};
const entry={channel:'blog',url:'https://example.test/entry',additional:[],missions:[0],experienced:true,disclosed:true};
const reason='합성 사례 검수';
const approval={revision:1,decision:'approved',experienced:true,mission:true,disclosed:true,reason};
const coupon={family:'coupon',code:'JOURNEY',version:0,spec:{method:'percent',value:100,minimum:1,maxDiscount:49000,
  active:true,first:true,product:'STARTER',free:true,limit:1,perOrg:1}};

async function scenario(t,kind){
  const ctx=await setup(t);
  const {request:r,member,at,db,clock}=ctx;
  const readers=['one','two','three'];
  for(const who of readers)await member(who);
  await member('other','business');
  await r('ops',desk+'catalog',coupon);
  let c=await approve(ctx,{kind,quota:2,channels:['blog'],...(kind==='delivery'?{venue_id:null,
    delivery:{options:['시험'],method:'가상 택배',expectedAt:at(9),feePayer:'brand'}}:{})});
  const path='/manage/campaigns/'+c.id;
  const change=(state,expected)=>r('ops',path+'/state',{version:c.version,state,reason},expected);
  await change('scheduled',403);
  const sale=await prepare(ctx,c,coupon.code);
  assert.equal(sale.o.state,'promotion');assert.equal(sale.payment,null);
  await r('other',sale.path+'/publish',{},403);
  await r('other',path,undefined,403);
  const publication=sale.path+'/publish';
  await r('brand',publication,{});await r('brand',publication,{},409);
  const apply='/campaigns/'+c.id+'/applications';
  await r('one',apply,request,403);
  const advance=h=>{clock.now=new Date(at(h))};
  advance(1);
  const list=await r('one','/campaigns');
  assert.equal(list[0].state,'open');
  if(kind==='visit')assert.equal(list[0].mapEligible,false);
  const apps=[];
  for(const who of readers)apps.push(await r(who,apply,request));
  await r('one',apply,request,409);
  await r('two','/reviewer/applications/'+apps[0].id,undefined,404);
  await r('one','/admin/console/inbox',undefined,403);
  advance(6);
  await r('one',apply,request,409);
  c=(await r('ops',path)).campaign;assert.equal(c.state,'closed');
  c=await change('selecting');
  const select=id=>ctx.raw('ops',path+'/selection',{ids:[id],status:'selected',reason});
  assert.equal((await select(apps[0].id)).status,200);
  const results=await Promise.all([select(apps[1].id),select(apps[2].id)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const index=results[0].ok?1:2;
  const exp=(i,action,extra={},who='brand',status)=>r(who,(who==='ops'||who==='brand'?'/manage':'/me')+
    '/applications/'+apps[i].id+'/experience',{reason,action,...extra},status);
  c=await change('experiencing');
  const submit=(i,expected,fields={})=>r(readers[i],'/me/applications/'+apps[i].id+'/review',{...entry,...fields},expected);
  const noRewards=async()=>assert.equal((await db.query('SELECT 1 FROM stamp_ledger UNION ALL SELECT 1 FROM user_stickers')).rowCount,0);
  advance(8);
  await submit(0,409);await noRewards();
  const finish=async()=>{c=await change('reviewing');c=await change('completed');assert.equal(c.state,'completed')};
  return {r,exp,apps,index,submit,noRewards,advance,at,db,finish};
}

test('Selection · repeated nominations count only new candidates and withdrawn applications cannot be flagged',async t=>{
  const ctx=await setup(t),{request:r,member,at,clock,db}=ctx;
  await member('one');await member('two');
  await r('ops',desk+'catalog',coupon);
  let c=await approve(ctx,{channels:['blog']});
  const {path}=await prepare(ctx,c,coupon.code);
  await r('brand',path+'/publish',{});
  const detail='/campaigns/'+c.id,nominate=ids=>r('brand','/business'+detail+'/candidates',{ids});
  clock.now=new Date(at(1));
  const [first,second]=await Promise.all(['one','two'].map(who=>r(who,detail+'/applications',request)));
  clock.now=new Date(at(6));
  c=(await r('ops','/manage'+detail)).campaign;
  await r('ops','/manage'+detail+'/state',{version:c.version,state:'selecting',reason});
  const flagged='/business/applicants/'+first.id+'/bookmark';
  await r('brand',flagged,{bookmarked:true});
  const counts=await Promise.all([nominate([first.id]),nominate([first.id])]);
  assert.deepEqual(counts.map(x=>x.count).sort(),[0,1]);
  assert.equal((await nominate([first.id,second.id])).count,1);
  await r('one','/me/applications/'+first.id+'/cancel',{});
  await r('brand',flagged,{bookmarked:false});
  await r('brand',flagged,{bookmarked:true},409);
  await r('brand','/business'+detail+'/candidates',{ids:[first.id]},404);
  await r('ops','/manage'+detail+'/selection',{ids:[first.id],status:'selected',reason},409);
  assert.equal((await db.query("SELECT 1 FROM audit_events WHERE action='application.candidates'")).rowCount,2);
});

test('Visit · schedule change, no-show/dispute, version checks and concurrent single grant',async t=>{
  const {r,exp,apps,index,submit,noRewards,at,db,finish}=await scenario(t,'visit');
  for(const i of [0,index])await exp(i,'scheduled',{scheduledAt:at(9)});
  const suggestion='/reviewer/applications/'+apps[0].id+'/visit';
  await r('one',suggestion,{preferredAt:at(10),reason});
  await exp(0,'scheduled',{scheduledAt:at(10)});
  await exp(index,'no_show');
  await submit(index,409);
  await exp(index,'disputed',{},'ops');
  await submit(index,409);
  await exp(index,'no_show',{},'ops');
  await exp(0,'completed');
  await submit(0,422,{disclosed:false});
  const item=await submit(0);
  const decision='/admin/reviews/'+item.id+'/decision';
  await r('brand',decision,approval,403);
  await r('ops',decision,{...approval,decision:'changes'});
  await noRewards();
  assert.equal((await submit(0,200,{url:'https://example.test/new'})).revision,2);
  await r('ops',decision,approval,409);await noRewards();
  const approveAgain=()=>r('ops',decision,{...approval,revision:2});
  await Promise.all([approveAgain(),approveAgain()]);await approveAgain();
  assert.deepEqual((await db.query(`SELECT (SELECT COUNT(*)::int FROM stamp_ledger) grants,
    (SELECT sum(amount)::int FROM stamp_ledger) amount,(SELECT COUNT(*)::int FROM user_stickers) stickers,
    (SELECT count(*)::int FROM review_decisions WHERE decision='approved') decisions,
    (SELECT count(*)::int FROM notifications WHERE kind IN ('stamps_awarded','sticker_awarded','review_approved')) notices`)).rows[0],
    {grants:1,amount:3,stickers:1,decisions:1,notices:3});
  assert.equal((await r('one','/me/activity')).balance,3);
  await finish();
});

test('Delivery · protected shipping, preparation, tracking, receipt, rejection and overdue review',async t=>{
  const {r,exp,apps,index,submit,noRewards,advance,db,finish}=await scenario(t,'delivery');
  for(const i of [0,index]){
    const who=['one','two','three'][i],other=i?'one':'two';
    const read='/manage/applications/'+apps[i].id+'/shipping';
    const shipping={name:'가상 수령인',phone:'000-0000-0000',address:'가상 도시 실습로'};
    await exp(i,'shipping_info',{shipping},other,404);
    await exp(i,'shipping_info',{shipping},who);
    assert(!JSON.stringify((await db.query('SELECT shipping FROM operations')).rows).includes(shipping.address));
    await r('other',read,{reason:'delivery'},403);
    assert.deepEqual(await r('brand',read,{reason:'delivery'}),shipping);
    await exp(i,'preparing');await exp(i,'shipped',{tracking:'LAB-ONLY-'+i});
    await exp(i,'received',{},'brand',403);
    await exp(i,'received',{},who);
    await r('brand',read,{reason:'delivery'},404);
    await exp(i,'completed');
  }
  const item=await submit(0);
  await r('ops','/admin/reviews/'+item.id+'/decision',{...approval,decision:'rejected'});
  await submit(0,409);advance(49);await submit(index,409);
  await noRewards();await finish();
});

test('Business detail keeps private review correspondence and operator notes inside their intended roles',async t=>{
  const {r,exp,apps,submit}=await scenario(t,'editorial');
  const a=apps[0],path='/campaigns/'+a.campaign_id;
  await exp(0,'completed');
  await r('ops','/manage/applications/'+a.id+'/note',{reason:'운영자만 보는 기록'});
  const item=await submit(0,200,{message:'운영자에게 보낸 글'});
  const decision='/admin/reviews/'+item.id+'/decision';
  await r('ops',decision,{...approval,decision:'changes',reason:'본인 보완 안내'});
  const own=await r('one','/reviewer/applications/'+a.id);
  assert.equal(own.review_reason,'본인 보완 안내');
  assert.equal(own.content.message,'운영자에게 보낸 글');
  const ops=await r('ops','/manage'+path);
  assert(ops.audit.some(e=>e.reason==='운영자만 보는 기록'));
  assert.equal(ops.applicants.find(row=>row.id===a.id).decisions[0].reason,own.review_reason);
  for(const prefix of ['/manage','/business']){
    const detail=await r('brand',prefix+path);
    assert(!JSON.stringify(detail).match(/운영자만 보는 기록|운영자에게 보낸 글|본인 보완 안내|정원에 따른 검토/));
    const selected=detail.applicants.find(row=>row.id===a.id);
    assert.equal(selected.content.url,entry.url);
    assert.equal(selected.channel_url,request.channelUrl);
    assert(!selected.public_profile);
    assert(!('reviewer_id' in selected));
    assert(!('decisions' in selected));
  }
});

test('Reviewer draft, dashboard, correction and submission share the same campaign deadline',async t=>{
  const {r,exp,apps,index,submit,noRewards,advance,finish}=await scenario(t,'editorial');
  const detail='/reviewer/applications/'+apps[0].id;
  await exp(0,'completed');await exp(index,'completed');
  const item=await submit(0);
  await r('ops','/admin/reviews/'+item.id+'/decision',{...approval,decision:'changes'});
  const draft={...entry,message:'수정 중'};
  advance(48);
  await r('one',detail+'/draft',draft,200,'PATCH');
  assert.equal((await r('one',detail)).draft.message,draft.message);
  advance(49);
  await r('one',detail+'/draft',{...draft,message:'덮어쓰기'},409,'PATCH');
  await submit(0,409);await submit(index,409);
  const after=await r('one',detail);
  assert.equal(after.draft.message,draft.message);
  assert.equal(after.review_overdue,true);
  for(const path of ['/me/activity','/reviewer/dashboard'])
    assert.equal((await r('one',path)).applications[0].review_overdue,true);
  await finish();await noRewards();
});

test('Saved channels are tied to a reviewer, revision and channel, and never part of the public campaign',async t=>{
  const ctx=await setup(t),{request:r,member,at,clock,db}=ctx;
  await member('reader');await member('second');
  const profile='/reviewer/profile',url='https://example.test/private-blog';
  const before=await r('reader',profile);
  const saved=await r('reader',profile,{...before,links:[{name:'등록 채널',type:'blog',url}]},200,'PATCH');
  await r('ops',desk+'catalog',coupon);
  const c=await approve(ctx,{channels:['blog','instagram']});
  const {path}=await prepare(ctx,c,coupon.code);
  await r('brand',path+'/publish',{});
  clock.now=new Date(at(1));
  const detail='/campaigns/'+c.id,apply=detail+'/applications';
  const data={...request,channelUrl:url,profileRevision:saved.revision};
  for(const [who,delta] of [['second',{}],['reader',{profileRevision:before.revision}],['reader',{channel:'instagram'}],['reader',{channelUrl:request.channelUrl}]]){
    assert.equal((await r(who,apply,{...data,...delta},409)).code,'PROFILE_CHANGED');
  }
  assert.equal((await db.query('SELECT 1 FROM applications')).rowCount,0);
  const a=await r('reader',apply,data);
  assert.equal(a.channel_url,url);
  for(const who of ['guest','second','reader','brand']){
    const publicView=await r(who,detail);
    assert(!JSON.stringify(publicView).includes(url));
    assert.equal(publicView.application?.id,who==='reader'?a.id:undefined);
  }
  assert(!(JSON.stringify(await r('brand','/business'+detail))).includes(url));
  assert.equal((await r('second',apply,request)).channel_url,request.channelUrl);
});

test('Publication · first purchase limit, revoked verification, no PG, no unauthorized applicant',async t=>{
  const ctx=await setup(t),{request:r,member,brand,at,db}=ctx;
  await member('one');
  await r('ops',desk+'catalog',coupon);
  const c=await approve(ctx),second=await approve(ctx);
  const q=await offer(ctx,second,coupon.code);
  const {path}=await prepare(ctx,c,coupon.code);
  await r('brand',shop+'orders',q,409);
  await r('brand',path+'/publish',{});
  ctx.clock.now=new Date(at(1));
  await r('one','/campaigns/'+c.id);
  await r('ops',review+brand.organization_id+'/decision',{revision:1,version:4,action:'revoke',reason});
  assert((await r('one','/campaigns/'+c.id)).applicationBlock);
  await r('one','/campaigns/'+c.id+'/applications',request,403);
  assert.equal((await db.query('SELECT 1 FROM simulated_pg UNION ALL SELECT 1 FROM sale_payments')).rowCount,0);
});

test('Local order guard · deny a nonzero quote and allow a separate non-first promotion for a repeat trial',async t=>{
  const ctx=await setup(t),{db,request:r,runtime}=ctx;
  const c=await approve(ctx),b=await offer(ctx,c);
  assert(b.amount>0);
  // Exercise the order handler with a genuine owner session and a normal full-price quote.
  // Only the transaction being tested has the additional local-only restriction.
  await assert.rejects(db.transaction(async tx=>{
    const cookie=Object.entries(ctx.cookies.brand).map(([k,v])=>k+'='+v).join('; ');
    const actor=await runtime.auth.actor(tx,{method:'POST',headers:{cookie}},shop+'orders',true);
    Object.assign(tx,{mode:runtime.mode,gateway:runtime.gateway,runtime:{...runtime,journey:journeyTarget('qa-0123456789abcdef')}});
    await createOrder({tx,actor,b,now:ctx.at(0)});
  }),{status:422,code:'PROMOTION_ONLY'});
  assert.equal((await db.query('SELECT 1 FROM sale_orders')).rowCount,0);
  await r('ops',desk+'catalog',coupon);
  assert.equal((await prepare(ctx,c,coupon.code)).o.state,'promotion');
  const second=await approve(ctx);
  await r('ops',desk+'catalog',{...coupon,code:'PAPER2',spec:{...coupon.spec,first:false}});
  assert.equal((await prepare(ctx,second,'PAPER2')).o.state,'promotion');
  assert.equal((await db.query("SELECT 1 FROM sale_rights WHERE state='assigned'")).rowCount,2);
  assert.equal((await db.query('SELECT 1 FROM simulated_pg UNION ALL SELECT 1 FROM sale_payments')).rowCount,0);
});

test('Brand listing · HTTP 500, visible retry, successful fresh read and reload',async t=>{
  const ctx=await lab(t);
  const member=await ctx.member('retry','business');
  const {cdp,evaluate,waitFor,fill,click,exceptions}=await chromium(t,null,{origin:ctx.origin});
  await cdp('Page.navigate',{url:ctx.origin+'/login'});
  await waitFor('[data-action=login]');
  await fill('[data-action=login] [name=email]',member.email);
  await fill('[data-action=login] [name=password]',member.password);
  await click('[data-action=login] button[type=submit]');
  const text=s=>until(()=>evaluate('document.body?.innerText.includes('+JSON.stringify(s)+')'),s);
  await text('선택한 범위에 등록된 캠페인이 없어요');
  // In this disposable schema fail a single SELECT inside the normal HTTP transaction.
  // No replacement data or browser interception. Let PostgreSQL abort and the server roll back.
  const transaction=ctx.db.transaction;
  let fail=true;
  ctx.db.transaction=run=>transaction(tx=>{
    const query=tx.query;
    tx.query=(sql,args)=>{
      if(fail&&sql.includes('AS unreviewed')){
        fail=false;
        return query('SELECT 1/0');
      }
      return query(sql,args);
    };
    return run(tx);
  });
  await cdp('Page.navigate',{url:ctx.origin+'/business/campaigns'});
  await text('정보를 불러오지 못했어요');
  ctx.expectedError('22012');
  assert(await evaluate(`performance.getEntriesByType('resource').some(x=>x.responseStatus===500)`));
  await evaluate(`Array.from(document.querySelectorAll('button')).find(x=>x.textContent==='다시 시도').click()`);
  await until(()=>evaluate(`!document.body.innerText.includes('정보를 불러오지 못했어요')&&performance.getEntriesByType('resource').some(x=>x.name.includes('/business/campaigns?')&&x.responseStatus===200)`),'recovered');
  await cdp('Page.navigate',{url:ctx.origin+'/business'});
  await text('선택한 범위에 등록된 캠페인이 없어요');
  await cdp('Page.reload',{ignoreCache:true});
  await until(()=>evaluate("performance.getEntriesByType('navigation')[0]?.type==='reload'"),'reloaded');
  await text('선택한 범위에 등록된 캠페인이 없어요');
  assert.deepEqual(exceptions,[]);
});
