import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {lab} from './helpers/identity.mjs';

const desk='/admin/console/',policy=desk+'settings/decisions';
test('decisions require recent operator MFA, consecutive versions, approved transitions and do not change prices',async t=>{
 const {db,member,admin,raw,request:r}=await lab(t);
 await admin();await member('reader');
 await r('reader',policy,undefined,403);
 // Treat punctuation as literal data and verify the filtered result on PostgreSQL.
 assert.deepEqual(await r('ops',desk+'stamps?q='+encodeURIComponent("O'Brien; [test]")),[]);
 assert.equal((await r('ops',desk+'stamps?q=reader')).length,1);
 const list=await r('ops',policy);
 assert.equal(list.length,20);assert(list.every(item=>item.state==='pending'));
 const change={topic:'price',version:0,state:'draft',reference:'DOC-1'};
 await r('ops',policy,{...change,state:'active'},422);
 await r('ops',policy,{...change,reference:'untrusted'},422);
 const before=await db.query('SELECT * FROM service_products ORDER BY id');
 const results=await Promise.all([raw('ops',policy,change),raw('ops',policy,change)]);
 assert.equal(results.filter(res=>res.status===200).length,1);
 for(const [i,state] of ['review','approved','planned','active','ended'].entries())
  await r('ops',policy,{...change,reference:'DOC-99',state,version:i+1});
 const price=(await r('ops',policy)).find(x=>x.topic==='price');
 assert.equal(price.history.length,6);
 assert(price.history.every(row=>row.reference==='DOC-1'));
 assert.deepEqual((await db.query('SELECT * FROM service_products ORDER BY id')).rows,before.rows);
 await db.exec("UPDATE login_sessions SET mfa_at=now()-interval '45 minutes' WHERE mfa_at IS NOT NULL");
 await r('ops',policy,undefined,403);
});
test('digital reward: reserved stock, private grant, competing issue/use, code reuse, cancellation and ledger',async t=>{
 const {db,member,admin,request:r,raw}=await lab(t);
 const a=await member('reader');await member('other');await admin();
 await r('ops',desk+'stamps/adjust',{amount:6,accountId:a.id,reason:'검증용 잔액',idempotencyKey:randomUUID()});
 const item={id:'digital',name:'쿠폰',cost:3,unitCost:500,active:true,digital:true,supplier:'가상 협찬사',payer:'가상 브랜드'};
 await r('ops',desk+'rewards',item);
 await r('ops',desk+'rewards/digital/stock',{delta:2,reason:'입고',idempotencyKey:randomUUID()});
 const redeem=()=>r('reader','/reviewer/rewards/digital/redeem',{expectedCost:3,idempotencyKey:randomUUID()});
 const first=await redeem(),second=await redeem();
 const month=new Date(Date.now()+9*3600000).toISOString().slice(0,7);
 await r('ops',desk+'budgets/'+month,{amount:900,reason:'재고 경고 검증'},200,'PATCH');
 assert.equal((await r('ops',desk+'rewards')).budget.remaining,-100);
 const key=randomUUID().toUpperCase(),grant={voucher:key,reason:key};
 const issue=desk+'redemptions/'+first.id+'/fulfilled',cancel='/reviewer/redemptions/'+second.id+'/cancel';
 const reveal='/reviewer/redemptions/'+first.id+'/reveal';
 await r('ops',issue,{...grant,expires:'2000-01-01'},422);
 await r('ops',issue,{...grant,expires:'2050-02-30'},422);
 grant.expires='2099-01-01';
 const two=await Promise.all([r('ops',issue,grant),r('ops',issue,grant)]);
 assert(!JSON.stringify(two).includes(key));
 assert.equal((await db.query('SELECT * FROM reward_vouchers')).rowCount,1);
 await r('other',reveal,{},404);
 assert.equal((await r('reader',reveal,{})).code,key);
 await r('ops',desk+'redemptions/'+second.id+'/fulfilled',{voucher:key.replaceAll('-','')},409);
 await r('reader',cancel,{});await r('reader',cancel,{});
 await r('ops',desk+'redemptions/'+second.id+'/fulfilled',{voucher:randomUUID()},409);
 await r('reader','/reviewer/redemptions/'+first.id+'/cancel',{},409);
 const use=()=>raw('ops',desk+'redemptions/'+first.id+'/used',{});
 assert.deepEqual((await Promise.all([use(),use()])).map(v=>v.status).sort(),[200,409]);
 await r('reader',reveal,{},404);
 const catalog=await r('reader','/reviewer/rewards');
 assert.equal(catalog.balance,3);assert.equal(catalog.items.find(x=>x.id==='digital').stock,1);
 for(const obj of [await r('reader','/reviewer/redemptions'),await r('ops',desk+'rewards?status=all'),
   (await db.query('SELECT * FROM audit_events')).rows,(await db.query('SELECT * FROM reward_vouchers')).rows])
   assert(!JSON.stringify(obj).includes(key));
});
