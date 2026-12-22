import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lab} from './helpers/identity.mjs';
import {audit,notify} from '../server/records.mjs';
import {isolated} from './helpers/postgres.mjs';
import {migrate,seed} from '../server/db.mjs';
import {security} from '../server/auth/security.mjs';
import {issueVoucher,revealVoucher} from '../server/vouchers.mjs';
import {drainMail,recordReceipt} from '../server/transaction-mail.mjs';
import {adjustBalance} from '../server/admin-operations.mjs';
import {adjustStock,redeem as exchangeItem} from '../server/rewards.mjs';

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

test('교환 재검증 · 가격이 같은 상품 수정도 재확인하고 최초 신청 버전으로만 재시도한다',async t=>{
 const {r,db,redeem}=await fixture(t);
 const shop=()=>r('reader','/reviewer/rewards?versioned=1');
 const first={...key(),expectedVersion:1},accepted=await redeem('reader',first);
 await r('ops',admin+'rewards/tea',{...item,name:'다른 이용권',version:1},200,'PATCH');
 const stale={...key(),expectedCost:3,expectedVersion:1};
 assert.equal((await r('reader',exchange,stale,409)).code,'VERSION_CONFLICT');
 assert.equal((await redeem('reader',first)).id,accepted.id);
 assert.equal((await r('reader',exchange,{...first,expectedVersion:2},409)).code,'IDEMPOTENCY_MISMATCH');
 const current=await shop();
 assert.equal(current.items[0].version,2);
 assert.equal(current.items[0].stock,1);
 assert.equal(current.balance,6);
 assert.equal((await redeem('reader',{...stale,expectedVersion:2})).item_name,'다른 이용권');
 assert.deepEqual((await db.query('SELECT item_version FROM reward_redemptions ORDER BY item_version')).rows,
   [{item_version:1},{item_version:2}]);
});

test('쿠폰 재검증 · 교환 번호의 대소문자가 달라도 지급·조회·사용과 알림 대상이 일치한다',async t=>{
 const {r,redeem}=await fixture(t);
 const {id}=await redeem(),proof=grant(),upper=id.toUpperCase();
 await r('ops',orders+upper+'/fulfilled',proof);
 assert((await r('reader',mine+'/'+id+'/reveal',{})).code===proof.voucher);
 assert((await r('reader',mine+'/'+upper+'/reveal',{})).code===proof.voucher);
 await r('ops',orders+upper+'/used',{});
 const inbox=await r('reader','/reviewer/inbox');
 assert.equal(inbox.filter(n=>n.subject===id).length,3);
});

test('수신 재검증 · 발송 도중 해제 후 재동의해도 과거 429를 다시 보내지 않고 접수 증거는 보존한다',async t=>{
 const {r,db,runtime,redeem}=await fixture(t);
 const group=muted=>r('reader','/reviewer/inbox/preferences',{muted},200,'PATCH');
 const all=notifications=>r('reader','/auth/preferences',{notifications,marketing:false});
 const next=f=>drainMail(db,runtime,f);
 assert.equal(await next(async()=>{
   await group(['rewards']);await group([]);
   return new Response(null,{status:429});
 }),'cancelled');
 await redeem();
 assert.equal(await next(async()=>{
   await all(false);await all(true);
   return new Response(null,{status:429});
 }),'cancelled');
 await redeem();
 assert.equal(await next(async()=>{
   await group(['rewards']);await group([]);
   return Response.json({id:'acknowledged'});
 }),'accepted');
 assert(await recordReceipt(db,'acknowledged','delivered'));
 assert.equal(await next(async()=>assert.fail('추가 발송 금지')),null);
});

test('알림 재검증 · 뒤늦게 쌓인 101건보다 오래된 보상만 찾아 읽고 다른 활동과 계정을 보존한다',async t=>{
 const {r,reader,member,adjust,db,redeem}=await fixture(t);
 const second=await member('second');
 await adjust(second.id,3);
 const {id}=await redeem();
 await db.query(`INSERT INTO notifications(id,account_id,kind,subject,message)
   SELECT gen_random_uuid(),$1,'review_due',gen_random_uuid()::text,'마감' FROM generate_series(1,101)`,[reader.id]);
 const path='/reviewer/inbox';
 const rewards=await r('reader',path+'?group=rewards');
 assert.deepEqual(rewards.map(n=>n.kind).sort(),['reward_requested','stamps_adjusted']);
 assert.equal((await r('reader',path+'?group=rewards&campaign='+id)).length,1);
 await r('reader',path+'/read-all',{group:'rewards'});
 assert((await r('reader',path+'?group=rewards')).every(n=>n.read_at));
 assert.equal((await r('second',path+'?group=unread')).length,1);
 assert.equal((await r('reader',path+'?group=activity')).length,100);
 const activity=path+'?group=activity&paged=1';
 const first=await r('reader',activity),last=await r('reader',activity+'&after='+first.next);
 assert.equal(last.rows.length,1);
 assert.equal(last.next,null);
 assert.equal(new Set([...first.rows,...last.rows].map(n=>n.id)).size,101);
 assert.deepEqual((await r('second',activity+'&after='+first.next)).rows,[]);
 assert.equal((await db.query('SELECT * FROM notifications WHERE account_id=$1 AND read_at IS NULL',[reader.id])).rowCount,101);
 await r('reader',path+'/read-all',{group:'invalid'},422);
});

test('교환 목록 · 같은 시각의 201건을 체험단과 운영자가 빠짐없이 조회하고 타인 기준점은 차단한다',async t=>{
 const {r,db,reader,adjust,member,redeem}=await fixture(t,202);
 await r('ops',admin+'rewards/tea',{...item,perAccountLimit:null,version:1},200,'PATCH');
 await adjust(reader.id,594);
 const actor={id:reader.id,role:'reviewer'};
 await db.transaction(async tx=>{
   for(let i=0;i<201;i++)await exchangeItem(tx,actor,'tea',key());
 });
 const first=await r('ops',admin+'rewards');
 assert.equal(first.redemptions.length,200);
 await r('ops',orders+first.next+'/rejected',{reason});
 const last=await r('ops',admin+'rewards?after='+first.next);
 assert.equal(last.redemptions.length,1);
 assert.equal(last.next,null);
 const ids=[...first.redemptions,...last.redemptions].map(x=>x.id);
 assert.equal(new Set(ids).size,201);
 const rows=[];
 let after;
 do{
   const page=await r('reader',mine+'?paged=1'+(after?'&after='+after:''));
   rows.push(...page.rows.map(x=>x.id));
   after=page.next;
   assert(rows.length<=201);
 }while(after);
 assert.deepEqual(rows,ids.reverse());
 const second=await member('second');
 await adjust(second.id,3);
 const other=await redeem('second');
 assert.deepEqual(await r('reader',mine+'?after='+other.id),[]);
 await r('reader',mine+'?after=bad',undefined,422);
});

test('034 → 035 · 기존 지급 쿠폰·원장·대기 메일을 보존하고 이전 교환의 상품 버전을 추정하지 않는다',async t=>{
 const db=await isolated(t,{mode:'test',through:'034_profile_revisions.sql'});
 await seed(db);
 const id=randomUUID(),original=id.toUpperCase(),proof=grant();
 const vault=security({hosted:false},process.env);
 await db.transaction(async tx=>{
   tx.vault=vault;
   await tx.exec(`INSERT INTO members(account_id,role,email,status,verified_at)
     VALUES ('rookie','reviewer','upgrade@example.test','ACTIVE',now());
     INSERT INTO reward_items(id,name,cost,version,digital,supplier,payer) VALUES('tea','변경 상품',4,2,true,'공급','부담');
     INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES(gen_random_uuid(),'rookie',3,'기존 적립')`);
   await tx.query(`WITH debit AS (
       INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES(gen_random_uuid(),'rookie',-3,'기존 교환') RETURNING id)
     INSERT INTO reward_redemptions(id,account_id,item_id,item_name,cost,idempotency_key,debit_entry_id,digital,status)
       SELECT $1,'rookie','tea','기존 상품',3,'prior-claim',id,true,'fulfilled' FROM debit`,[id]);
   await issueVoucher(tx,original,proof.voucher,proof.expires);
   await audit(tx,'operator',null,'reward.fulfilled',original,'디지털 쿠폰 지급');
   await notify(tx,'rookie','reward_fulfilled',original,'기존 지급');
 });
 const snapshot=async()=> (await db.query(`SELECT r.id,r.cost,r.item_name,r.status,v.ciphertext,
   (SELECT sum(amount) FROM stamp_ledger) AS balance,m.notification_id,m.state
   FROM reward_redemptions r JOIN reward_vouchers v ON r.id=v.redemption_id CROSS JOIN transaction_mail m`)).rows;
 const before=await snapshot();
 assert.equal(before.length,1);
 assert.equal(before[0].state,'queued');
 await assert.rejects(migrate(db,{checkOnly:true}),/Pending migration: 035/);
 await migrate(db);await migrate(db);
 assert.deepEqual(await snapshot(),before);
 assert.equal((await db.query('SELECT item_version FROM reward_redemptions')).rows[0].item_version,null);
 const opened=await db.transaction(tx=>revealVoucher({tx:Object.assign(tx,{vault}),actor:{id:'rookie',role:'reviewer'},m:[null,id]}));
 assert(opened.code===proof.voucher);
 await db.exec("UPDATE members SET notifications=false WHERE account_id='rookie'");
 assert.deepEqual((await db.query('SELECT state,retry_blocked FROM transaction_mail')).rows,[{state:'cancelled',retry_blocked:true}]);
});
