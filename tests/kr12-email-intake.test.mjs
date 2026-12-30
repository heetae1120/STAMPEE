import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {Webhook} from 'svix';
import {lab,inbox,signup} from './helpers/identity.mjs';
import {deliverMail,stageMail} from '../server/delivery.mjs';
import {receiveMail} from '../server/auth/receipts.mjs';

// Rehearse a copy of the loopback outbox message through the real serializer.
// Only the origin changes. The public URL is never visited and the transport
// never calls fetch. Production approvals and the original attempt stay intact.
async function rehearse(db,origin,to){
  const local=await inbox(to,'verify');
  const source=new URL(local.link);
  assert.equal(source.origin,origin);
  assert.equal(source.pathname,'/confirm');
  assert.equal(source.search,'');
  const c={mode:'staging',hosted:true,origin:'https://stampee.co.kr',selected:{EMAIL:'resend'}};
  const e={EMAIL_FROM:'auth@stampee.co.kr',SUPPORT_EMAIL:'help@example.test',AUTH_SEND_ENABLED:'true',RESEND_API_KEY:randomUUID()};
  const mail={template:'verify',to,link:c.origin+source.pathname+source.hash};
  await stageMail(db,mail);
  const requests=[],id=randomUUID();
  const transport=async(url,init)=>{
    requests.push({url,init});
    return Response.json({id});
  };
  const deliver=()=>deliverMail(db,c,e,mail,null,transport);
  await Promise.all([deliver(),deliver()]);
  assert.equal(requests.length,1);
  const [{url,init}]=requests;
  assert.equal(url,'https://api.resend.com/emails');
  assert.equal(init.method,'POST');
  assert.equal(init.headers['Idempotency-Key'],mail.deliveryId);
  const message=JSON.parse(init.body);
  assert.deepEqual(message.to,[to]);
  assert.equal(message.from,e.EMAIL_FROM);
  assert.equal(message.reply_to,e.SUPPORT_EMAIL);
  assert.equal(message.subject,'[STAMPEE] 회원가입 이메일 인증');
  const link=message.html.match(/<a href="([^"]+)"/)?.[1];
  assert(link===mail.link&&message.text.includes(link));
  assert(!init.body.includes(origin)&&!init.body.includes(e.RESEND_API_KEY));
  const token=new URL(link).hash.match(/^#verify=([a-z0-9-]+)$/)?.[1];
  assert(token&&token===local.token);

  const secret='whsec_'+randomBytes(32).toString('base64'),event=randomUUID(),time=new Date();
  const body=JSON.stringify({type:'email.delivered',data:{email_id:id,to:[to]}});
  const headers={'svix-id':event,'svix-timestamp':String(Math.floor(+time/1000)),
    'svix-signature':new Webhook(secret).sign(event,time,body)};
  for(let i=0;i<2;i++)await receiveMail(db,secret,Buffer.from(body),headers);
  const receipts=await db.query(`SELECT a.state,r.outcome FROM delivery_attempts a
    JOIN auth_mail_results r ON r.delivery_id=a.id WHERE a.id=$1`,[mail.deliveryId]);
  assert.deepEqual(receipts.rows,[{state:'accepted',outcome:'delivered'}]);
  return token;
}

test('KR12 · 브랜드·체험단 이메일 가입, 모의 Resend 발송·수신과 계정별 인증 후 재로그인',async t=>{
  const {db,request:r,origin}=await lab(t);
  const users=[signup('business'),signup('reviewer')];
  for(const user of users){
    const {role,email}=user;
    const status=await r(role,'/auth/status');
    assert.equal(status.signupEnabled,true);
    user.version=status.policy;
    await r(role,'/auth/signup',user);
    await r(role,'/auth/resend',{email});
    user.token=await rehearse(db,origin,email);
    // A delivery receipt alone must not activate a user.
    assert.equal((await r(role,'/auth/login',user,403)).code,'VERIFY_EMAIL');
  }
  assert.equal((await db.query("SELECT id FROM delivery_attempts WHERE state='local' AND template='verify'")).rowCount,2);
  const [brand,reader]=users;
  await r(reader.role,'/auth/verify',{...reader,token:brand.token},403);
  assert.equal((await db.query("SELECT account_id FROM members WHERE status='EMAIL_UNVERIFIED'")).rowCount,2);
  for(const {role,email,password,token} of users){
    const credentials={email,password};
    await r(role,'/auth/verify',{...credentials,token});
    await r(role,'/auth/verify',{...credentials,token},400);
    assert.deepEqual(await r(role,'/auth/login',credentials),{role,ready:false});
    await r(role,'/auth/onboard',{nickname:role,organization:'가상 브랜드',region:'서울',categories:['cafe']});
    const actor=await r(role,'/me');
    assert.equal(actor.role,role);
    const account=await r(role,'/auth/account');
    assert.equal(account.channel,'email');
    assert.equal(account.email,email);
    assert.equal(account.teams.length,role==='business'?1:0);
    await r(role,'/auth/logout',{});
    assert.deepEqual(await r(role,'/auth/login',credentials),{role,ready:true});
    assert.equal((await r(role,'/me')).id,actor.id);
  }
  assert.equal((await db.query("SELECT digest FROM auth_links WHERE purpose='verify'")).rowCount,0);
});
