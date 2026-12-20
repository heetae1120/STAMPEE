import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lab} from './helpers/identity.mjs';
import {notify} from '../server/records.mjs';
import {drainMail,recordReceipt} from '../server/transaction-mail.mjs';
import {adjustBalance} from '../server/admin-operations.mjs';
import {adjustStock} from '../server/rewards.mjs';

const admin='/admin/console/',orders=admin+'redemptions/',mine='/reviewer/redemptions';
const exchange='/reviewer/rewards/tea/redeem',stock=admin+'rewards/tea/stock';
const item={id:'tea',name:'찻집 교환권',digital:true,supplier:'시험 공급처',payer:'시험 부담',cost:3,
 unitCost:1000,perAccountLimit:2,active:true};
const key=()=>({idempotencyKey:randomUUID()});
const grant=()=>({voucher:randomUUID().toUpperCase(),expires:'2099-05-01'});
const reason='합성 자료 대조';
async function fixture(t,quantity=2){
 const ctx=await lab(t),r=ctx.request;
 const reader=await ctx.member('reader'),ops=await ctx.admin();
 const adjust=(accountId,amount)=>r('ops',admin+'stamps/adjust',{accountId,amount,reason,...key()});
 await adjust(reader.id,9);
 await r('ops',admin+'rewards',item);
 await r('ops',stock,{delta:quantity,reason,...key()});
 const redeem=(who='reader',body=key())=>r(who,exchange,{expectedCost:item.cost,...body});
 return {...ctx,reader,ops,redeem,adjust,r};
}

test('원장과 재고 · 같은 요청의 동시 처리와 사유 변경을 구분한다',async t=>{
 const {reader,ops,db,r}=await fixture(t,1);
 const actor={...ops,permissions:['stamp.adjust','reward.inventory']};
 // Separate transactions reproduce contention without serializing on an HTTP login session.
 for(const [operation,b] of [
  [(tx,b)=>adjustBalance(tx,actor,b),{accountId:reader.id,amount:-1,reason,...key()}],
  [(tx,b)=>adjustStock(tx,actor,'tea',b),{delta:1,reason,...key()}]
 ]){
  const run=body=>db.transaction(tx=>operation(tx,body));
  const results=await Promise.all([run(b),run(b),run(b)]);
  assert.equal(results.filter(x=>!x.replayed).length,1);
  await assert.rejects(run({...b,reason:'바뀐 처리 근거'}),{status:409,code:'IDEMPOTENCY_MISMATCH'});
 }
 const shop=await r('reader','/reviewer/rewards');
 assert.equal(shop.balance,8);
 assert.equal(shop.items[0].stock,2);
 assert.equal((await db.query('SELECT * FROM stamp_ledger')).rowCount,2);
 assert.equal((await db.query('SELECT * FROM reward_stock_movements')).rowCount,2);
});

test('교환 · 중복 응답의 필드 최소화, 가격 변경 및 타인 내역 차단',async t=>{
 const {redeem,member,r,db}=await fixture(t);
 await member('second');
 const b=key(),first=await redeem('reader',b),again=await redeem('reader',b);
 assert.deepEqual(Object.keys(first).sort(),Object.keys(again).sort());
 assert.equal(first.id,again.id);
 await r('reader',exchange,{...b,expectedCost:4},409);
 await r('ops',admin+'rewards/tea',{...item,cost:4,version:1},200,'PATCH');
 await r('reader',exchange,{...key(),expectedCost:3},409);
 await r('second',mine+'?id='+first.id,undefined,404);
 const cancelled=await r('reader',mine+'/'+first.id+'/cancel',{});
 for(const response of [first,again,cancelled]){
  for(const name of ['unit_cost','payer','supplier','debit_entry_id','refund_entry_id','idempotency_key','decided_by'])
    assert(!(name in response),name);
 }
 assert.equal((await db.query("SELECT * FROM reward_stock_movements WHERE kind='release'")).rowCount,1);
});

test('교환 · 마지막 재고 경쟁, 취소와 반려 경합, 환급과 재고 복원 각 한 번',async t=>{
 const {member,adjust,r,db,raw}=await fixture(t,1);
 const other=await member('other');
 await adjust(other.id,5);
 const attempts=await Promise.all(['reader','other'].map(who=>raw(who,exchange,{expectedCost:3,...key()})));
 assert.deepEqual(attempts.map(x=>x.status).sort(),[200,409]);
 const i=attempts.findIndex(x=>x.ok),winner=['reader','other'][i];
 const {id}= (await attempts[i].json()).data;
 const decisions=await Promise.all([raw(winner,mine+'/'+id+'/cancel',{}),raw('ops',orders+id+'/rejected',{reason})]);
 assert.deepEqual(decisions.map(x=>x.status).sort(),[200,409]);
 const shop=await r(winner,'/reviewer/rewards');
 assert.equal(shop.balance,i===0?9:5);
 assert.equal(shop.items[0].stock,1);
 const [row]=(await db.query('SELECT id,status FROM reward_redemptions')).rows;
 assert.equal((await db.query('SELECT * FROM stamp_ledger')).rowCount,4);
 const notices=(await db.query("SELECT kind FROM notifications WHERE subject=$1 AND kind<>'reward_requested'",[id])).rows;
 assert.deepEqual(notices,[{kind:'reward_'+row.status}]);
 const report=await r('ops',admin+'rewards?status=all');
 assert.equal(report.items[0].reserved,0);assert.equal(report.items[0].movement_total,1);
});

test('디지털 지급 · 재시도와 상충하는 쿠폰을 구분하며 사용 후 번호를 숨긴다',async t=>{
 const {r,db,redeem,member}=await fixture(t);
 await member('second');
 const {id}=await redeem(),proof=grant(),path=orders+id+'/fulfilled';
 const first=await r('ops',path,proof);
 await r('ops',path,{...proof,voucher:proof.voucher.toLowerCase()});
 await r('ops',path,grant(),409);
 await r('ops',path,{...proof,expires:'2099-05-02'},409);
 await r('second',mine+'/'+id+'/reveal',{},404);
 assert((await r('reader',mine+'/'+id+'/reveal',{})).code===proof.voucher);
 await r('ops',orders+id+'/used',{});
 await r('reader',mine+'/'+id+'/reveal',{},404);
 await r('reader',mine+'/'+id+'/cancel',{},409);
 const history=await r('reader',mine+'?id='+id);
 assert(history[0].used_at);
 const inbox=await r('reader','/reviewer/inbox');
 for(const kind of ['reward_requested','reward_fulfilled','reward_used'])
   assert.equal(inbox.filter(n=>n.subject===id&&n.kind===kind).length,1);
 for(const data of [first,history,inbox,await r('ops',admin+'rewards?status=all'),
   ...(await Promise.all(['audit_events','transaction_mail','reward_vouchers'].map(async table=>(await db.query('SELECT * FROM '+table)).rows)))])
   assert(!JSON.stringify(data).includes(proof.voucher));
});

test('알림 · 취소·반려·사용 기록 구분, 보상 수신 해제와 재동의 시 대기행 폐기',async t=>{
 const {r,db,redeem,reader}=await fixture(t);
 const prefs=muted=>r('reader','/reviewer/inbox/preferences',{muted},200,'PATCH');
 const a=await redeem(),b=await redeem();
 const cancel=mine+'/'+a.id+'/cancel';
 await r('reader',cancel,{});await r('reader',cancel,{});
 await r('ops',orders+b.id+'/rejected',{reason});
 await r('ops',orders+b.id+'/rejected',{reason});
 await r('ops',orders+b.id+'/rejected',{reason:'다른 반려 사유'},409);
 const states=async()=> (await db.query('SELECT template,state FROM transaction_mail ORDER BY template')).rows;
 const kinds=['reward_cancelled','reward_rejected','reward_requested','reward_requested','stamps_adjusted'];
 assert.deepEqual((await states()).map(x=>x.template),kinds);
 await db.transaction(tx=>notify(tx,reader.id,'review_due',reader.id,'마감 안내'));
 await prefs(['rewards']);
 assert.equal((await states()).filter(x=>x.state==='cancelled').length,kinds.length);
 const c=await redeem();
 await r('ops',orders+c.id+'/fulfilled',grant());
 await r('ops',orders+c.id+'/used',{});
 await prefs([]);
 assert(!(await r('reader','/reviewer/inbox')).some(n=>n.subject===c.id));
 const deliveries=[];
 const send=async row=>{deliveries.push(row.template);return Response.json({id:randomUUID()})};
 while(await drainMail(db,{mode:'test',hosted:false},send)){}
 assert.deepEqual(deliveries,['review_due']);
 assert.equal((await r('reader','/reviewer/rewards')).balance,6);
 assert.equal((await r('reader',mine+'?id='+c.id)).length,1);
 assert.equal((await r('ops',admin+'rewards?status=all&id='+c.id)).redemptions.length,1);
});

test('알림 작업자 · 발송 직전 수신 설정 재검사, 동의 변경 중 429와 반송 억제',async t=>{
 const ctx=await lab(t),{db,member,runtime,request:r}=ctx;
 const {id}=await member('reader');
 const add=()=>db.transaction(tx=>notify(tx,id,'reward_requested',randomUUID(),'교환 신청',randomUUID()));
 await add();
 await db.query("INSERT INTO reviewer_profiles(account_id,muted_groups) VALUES($1,ARRAY['rewards']) ON CONFLICT(account_id) DO UPDATE SET muted_groups=EXCLUDED.muted_groups",[id]);
 const next=f=>drainMail(db,runtime,f);
 let calls=0;
 const provider=async()=>{calls++;return Response.json({id:'local-receipt'})};
 assert.equal(await next(provider),'skipped');
 assert.equal(calls,0);
 const prefs=muted=>r('reader','/reviewer/inbox/preferences',{muted},200,'PATCH');
 await prefs([]);await add();
 assert.equal(await next(async()=>{await prefs(['rewards']);return new Response(null,{status:429})}),'cancelled');
 await prefs([]);
 await add();assert.equal(await next(provider),'accepted');
 assert(await recordReceipt(db,'local-receipt','bounced'));
 await add();assert.equal(await next(provider),'skipped');
 assert.equal(calls,1);
});

test('운영 확인 · 메일 실패와 불명확한 접수는 자동 재전송하지 않고 식별 정보 없이 표시',async t=>{
 const {r,db,runtime,redeem,reader}=await fixture(t);
 await redeem();
 await drainMail(db,runtime,async()=>{throw Error('공급자 응답 유실')});
 await drainMail(db,runtime,async()=>new Response(null,{status:400}));
 assert.equal(await drainMail(db,runtime),null);
 const info=await r('ops',admin+'operations');
 assert.deepEqual(info.mailAttention.map(x=>x.state).sort(),['failed','unknown']);
 for(const x of info.mailAttention)assert.deepEqual(Object.keys(x).sort(),['attempts','changed_at','kind','state']);
 assert(!JSON.stringify(info.mailAttention).includes(reader.email));
 await db.exec("UPDATE login_sessions SET mfa_at=now()-interval '11 minutes' WHERE mfa_at IS NOT NULL");
 await r('ops',admin+'operations',undefined,403);
 await r('ops',stock,{delta:1,reason,...key()},403);
});

test('알림 · 전체 활동 알림 해제는 마케팅 설정과 분리되고 교환 내역은 유지된다',async t=>{
 const {r,db,redeem}=await fixture(t);
 const preference=notifications=>r('reader','/auth/preferences',{notifications,marketing:!notifications});
 const {id}=await redeem();
 await preference(false);
 assert.equal((await r('reader','/reviewer/dashboard')).notificationsEnabled,false);
 assert.equal((await db.query("SELECT * FROM transaction_mail WHERE state='cancelled'")).rowCount,2);
 await r('reader',mine+'/'+id+'/cancel',{});
 await preference(true);
 assert.equal((await r('reader','/reviewer/dashboard')).notificationsEnabled,true);
 assert.equal((await r('reader',mine+'?id='+id))[0].status,'cancelled');
 assert.equal((await db.query("SELECT * FROM transaction_mail WHERE state='queued'")).rowCount,0);
 assert.equal((await r('reader','/reviewer/inbox')).filter(x=>x.subject===id).length,1);
});

test('작업자 · 서로 다른 두 건에 같은 접수 번호가 돌아오면 두 번째 건은 확인 보류',async t=>{
 const {r,db,runtime,redeem}=await fixture(t);
 await redeem();
 const send=async()=>Response.json({id:'repeated-receipt'});
 assert.equal(await drainMail(db,runtime,send),'accepted');
 assert.equal(await drainMail(db,runtime,send),'unknown');
 assert.equal(await drainMail(db,runtime,send),null);
 assert(await recordReceipt(db,'repeated-receipt','delivered'));
 const states=(await r('ops',admin+'operations')).mail;
 assert.deepEqual(states,[{state:'delivered',count:1},{state:'unknown',count:1}]);
});

test('운영 설정 · 재고 경고 기준 반영, 신규 교환만 중지하고 기존 교환과 환급 보존',async t=>{
 const {r,redeem}=await fixture(t);
 const b=key(),first=await redeem('reader',b);
 const settings=await r('ops',admin+'settings');
 for(const [name,value] of [['reward.low_stock_threshold',0],['reward.redemption_enabled',false]]){
   const {version}=settings.find(row=>row.key===name);
   await r('ops',admin+'settings/'+name,{value,version,reason:'리워드 운영 일시 중단'},200,'PATCH');
 }
 assert.equal((await r('ops',admin+'rewards')).lowStock,0);
 assert.equal((await redeem('reader',b)).id,first.id);
 await r('reader',exchange,{...key(),expectedCost:3},409);
 await r('reader',mine+'/'+first.id+'/cancel',{});
 const shop=await r('reader','/reviewer/rewards');
 assert.equal(shop.balance,9);
 assert.equal(shop.items[0].stock,2);
 assert.equal(shop.enabled,false);
});
