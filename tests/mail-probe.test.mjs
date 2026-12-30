import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {isolated} from './helpers/postgres.mjs';
import {approvedProbe,confirmReceipt,mailProbe,runReceipt} from '../server/auth/mail-probe.mjs';
import {probePage} from '../server/auth/mail-probe-page.mjs';
import {receiveMail} from '../server/auth/receipts.mjs';
import {Webhook} from 'svix';

test('Receipt test cannot send on other deployments or take an arbitrary inbox',async()=>{
  const env={RENDER_GIT_COMMIT:'a'.repeat(40),STAMPEE_MAIL_CHECK_SHA:'a'.repeat(40),
    AUTH_SEND_ENABLED:'true',STAMPEE_MAIL_CHECK_UNTIL:Date.now()+20000,
    STAMPEE_MAIL_CHECK_TO:'local@example.test',STAMPEE_MAIL_FROM:'auth@stampee.co.kr',
    RESEND_API_KEY:randomUUID(),RESEND_WEBHOOK_SECRET:randomUUID()};
  assert(!approvedProbe(env,Date.now()));
  for(const mode of ['test','production','staging'])assert.equal(await mailProbe(null,{mode,hosted:true},env),'off');
  const pages=[];
  for(let i=0;i<2;i++){
    let headers;
    probePage({writeHead(status,h){assert.equal(status,200);headers=h},end(html){
      assert.equal(headers['Cache-Control'],'no-store');
      assert.equal(headers['Referrer-Policy'],'no-referrer');
      const nonce=html.match(/<script nonce="([^"]+)"/)[1];
      assert(headers['Content-Security-Policy'].includes("script-src 'nonce-"+nonce+"'"));
      assert(html.includes('history.replaceState')&&html.includes("credentials:'omit'"));
      assert(!html.includes(env.STAMPEE_MAIL_CHECK_TO));pages.push(nonce);
    }});
  }
  assert.notEqual(pages[0],pages[1]);
});

test('One attempt on parallel starts, provider receipt separate from explicit one-time confirmation',async t=>{
  const db=await isolated(t,{mode:'test'}),provider=randomUUID();
  let count=0,token;
  const send=async mail=>{
    count++;
    const link=mail.text.split('\n').find(s=>s.startsWith('https://'));
    assert(mail.html.includes(link));
    const url=new URL(link);
    assert.equal(url.origin,'https://stampy-staging.onrender.com');
    assert.equal(url.pathname,'/mail-check');
    assert(!url.search);
    token=url.hash.match(/^#verify=([a-f0-9]{64})$/)[1];
    return Response.json({id:provider});
  };
  const results=await Promise.all([runReceipt(db,send),runReceipt(db,send)]);
  assert.deepEqual(results.sort(),['accepted','already_claimed']);
  assert.equal(count,1);
  const secret='whsec_'+Buffer.from(randomUUID()).toString('base64'),event=randomUUID(),now=new Date();
  const payload=JSON.stringify({type:'email.delivered',data:{email_id:provider}});
  const headers={'svix-id':event,'svix-timestamp':String(Math.floor(now/1000)),
    'svix-signature':new Webhook(secret).sign(event,now,payload)};
  await receiveMail(db,secret,Buffer.from(payload),headers);
  const {rows}=await db.query('SELECT * FROM auth_links');
  assert.equal(rows.length,1);assert(!JSON.stringify(rows).includes(token));
  assert.equal(rows[0].account_id,null);
  assert.equal(rows[0].extra.confirmed,undefined);
  assert.equal(await confirmReceipt(db,'x'),false);
  assert.equal(await confirmReceipt(db,'b'.repeat(64)),false);
  const clicks=await Promise.all([confirmReceipt(db,token),confirmReceipt(db,token)]);
  assert.deepEqual(clicks.sort(),[false,true]);
  assert.equal((await db.query("SELECT outcome FROM auth_mail_results")).rows[0].outcome,'delivered');
  assert.equal((await db.query('SELECT * FROM members')).rowCount,0);
});

test('Lost response never retried and time-expired link cannot confirm',async t=>{
  const db=await isolated(t,{mode:'test'});
  let token;
  const lost=async mail=>{token=mail.text.match(/#verify=([a-f0-9]{64})/)[1];throw Error('timeout')};
  assert.equal(await runReceipt(db,lost),'unknown');
  assert.equal(await runReceipt(db,lost),'already_claimed');
  await db.query("UPDATE auth_links SET expires_at=now()-interval '2 minutes'");
  assert(token&&!await confirmReceipt(db,token));
});
