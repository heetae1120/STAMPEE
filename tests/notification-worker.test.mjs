import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {notify} from '../server/records.mjs';
import {drainMail,resend,recordReceipt} from '../server/transaction-mail.mjs';
import {lab} from './helpers/identity.mjs';

async function fixture(t){
 const {db,member,runtime}=await lab(t);
 const {id}=await member('reader');
 const add=(key=randomUUID(),kind='review_due')=>db.transaction(tx=>notify(tx,id,kind,id,'private content',key));
 const next=send=>drainMail(db,runtime,send);
 const rows=async()=> (await db.query('SELECT * FROM transaction_mail ORDER BY changed_at')).rows;
 return {db,add,id,next,rows};
}
test('transactional mail rollback, stable event identity, concurrent claims and signed-off receipts',async t=>{
 const {db,id,add,next,rows}=await fixture(t);
 await assert.rejects(db.transaction(async tx=>{await notify(tx,id,'review_due',id,'private content');throw Error('abort')}));
 await add('optional','announcement');assert.equal((await rows()).length,0);
 await Promise.all([add('event'),add('event')]);
 const [row]=await rows();
 assert(!JSON.stringify(row).includes('private content'));
 const e={EMAIL_FROM:'sender@example.test',RESEND_API_KEY:randomUUID(),TRANSACTION_SEND_ENABLED:'true'};
 const c={hosted:true,mode:'staging',selected:{EMAIL:'resend'},origin:'https://example.test'};
 let calls=0;
 const send=resend(c,e,async(url,opt)=>{
   calls++;
   assert.equal(url,'https://api.resend.com/emails');
   assert.equal(opt.headers['Idempotency-Key'],row.notification_id);
   assert.equal(opt.redirect,'error');assert(!opt.body.includes('private content'));
   return Response.json({id:'synthetic'});
 });
 assert.throws(()=>resend({...c,mode:'production'},e,send));
 await Promise.all(Array.from({length:6},()=>next(send)));
 assert.equal(calls,1);
 assert.equal((await rows())[0].state,'accepted');
 assert(await recordReceipt(db,'synthetic','delivered'));
 assert(!await recordReceipt(db,'synthetic','delivered'));
 assert(await recordReceipt(db,'synthetic','bounced'));
 await add();await next(send);
 assert.equal(calls,1);assert((await rows()).some(x=>x.state==='suppressed'));
});
test('timeout, stale claim, deferred work, refusal cap, suppression and held history never replay',async t=>{
 const {db,add,next,rows,id}=await fixture(t);
 let calls=0;
 const reject=async()=>{calls++;return new Response(null,{status:429})};
 await add();
 assert.equal(await next(async()=>{throw Error('ambiguous')}),'unknown');
 await add();await db.exec("UPDATE transaction_mail SET state='sending',changed_at=now()-interval '10 minutes' WHERE state='queued'");
 await add();await db.exec("UPDATE transaction_mail SET state='held' WHERE state='queued'");
 await add();await db.exec("UPDATE transaction_mail SET due_at=now()+interval '1 hour' WHERE state='queued'");
 assert.equal(await next(reject),null);
 for(let i=0;i<3;i++){
   await db.exec("UPDATE transaction_mail SET due_at=now() WHERE state='queued'");
   assert.equal(await next(reject),i===2?'failed':'queued');
 }
 await add();await db.query('UPDATE members SET notifications=false WHERE account_id=$1',[id]);
 assert.equal(await next(reject),null);
 assert.equal(calls,3);
 assert.deepEqual((await rows()).map(x=>x.state).sort(),['cancelled','failed','held','unknown','unknown']);
});
