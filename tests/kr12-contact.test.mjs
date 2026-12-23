import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {supportEmail} from '../server/support-contact.mjs';
import {createAppServer} from '../server/http.mjs';
import {deliverMail} from '../server/delivery.mjs';
import {resend} from '../server/transaction-mail.mjs';

const contact='help+beta@example.test';
const env={SUPPORT_EMAIL:contact,EMAIL_FROM:'identity@send.example.test',RESEND_API_KEY:randomUUID(),
  AUTH_SEND_ENABLED:'true',TRANSACTION_SEND_ENABLED:'true'};
const runtime={hosted:true,mode:'staging',selected:{EMAIL:'resend'},origin:'https://example.test'};

test('KR12 · 문의 주소는 단일 메일함으로 제한하며 발신 주소로 대체하지 않는다',()=>{
  assert.equal(supportEmail({}), '');
  assert.equal(supportEmail({...env,SUPPORT_EMAIL:''}), '');
  assert.equal(supportEmail(env),contact);
  for(const value of ['<help@example.test>',contact+'\n',contact+'\r\nBcc: another@example.test',
    contact+'?bcc=other@example.test','help%0d%0a@example.test',contact+',a@example.test',
    'a..b@example.test','a@-example.test','x'.repeat(65)+'@example.test','a@localhost']){
    assert.throws(()=>supportEmail({SUPPORT_EMAIL:value}),{message:'Invalid SUPPORT_EMAIL'});
  }
});

test('KR12 · 서버 설정만 FAQ와 공통 하단의 문의 주소에 반영한다',async t=>{
  const root=await mkdtemp(join(tmpdir(),'stampee-contact-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'dist'));
  await writeFile(join(root,'dist/index.html'),'<html><head></head><body></body></html>');
  const db={native:true,transaction:fn=>fn({query:async()=>({rows:[]})})};
  const saved=process.env.SUPPORT_EMAIL;
  t.after(()=>{if(saved===undefined)delete process.env.SUPPORT_EMAIL;else process.env.SUPPORT_EMAIL=saved});
  for(const configured of [false,true]){
    if(configured)process.env.SUPPORT_EMAIL=contact;else delete process.env.SUPPORT_EMAIL;
    const current={...runtime};
    const server=createAppServer(db,{mode:current.mode,runtime:current,root});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>server.close());
    current.origin='http://127.0.0.1:'+server.address().port;
    for(const path of ['/faq','/login']){
      const res=await fetch(current.origin+path+'?SUPPORT_EMAIL=other@example.test');
      assert.equal(res.status,200);
      const page=await res.text();
      assert.equal(page.includes(`<meta name="stampee-support" content="${contact}">`),configured);
      assert(!page.includes('other@example.test'));
    }
  }
});

test('KR12 · 인증과 알림의 회신 주소는 발신·수신자와 분리되고 발송 승인 조건을 유지한다',async()=>{
  const db={query:async()=>({rows:[{}]})};
  const to='recipient@example.test';
  const messages=[];
  const transport=async(url,request)=>{
    assert.equal(url,'https://api.resend.com/emails');
    messages.push(JSON.parse(request.body));
    return Response.json({id:randomUUID()});
  };
  for(const template of ['verify','reset']){
    const mail={template,to,reply_to:'other@example.test',deliveryId:randomUUID(),link:runtime.origin+'/confirm#'+template+'='+randomUUID()};
    await deliverMail(db,runtime,env,mail,null,transport);
    await assert.rejects(deliverMail(db,runtime,{...env,AUTH_SEND_ENABLED:'false'},mail,null,transport),{code:'MAIL_OFF'});
  }
  const notification={id:randomUUID(),template:'selected',to,reply_to:'other@example.test'};
  await resend(runtime,env,transport)(notification);
  assert.throws(()=>resend(runtime,{...env,TRANSACTION_SEND_ENABLED:'false'},transport),/Mail disabled/);
  assert.equal(messages.length,3);
  for(const msg of messages){
    assert.equal(msg.from,env.EMAIL_FROM);
    assert.deepEqual(msg.to,[to]);
    assert.equal(msg.reply_to,contact);
    if(msg.html)assert(msg.html.includes('원문과 인증 링크를 삭제'));
  }
  await resend(runtime,{...env,SUPPORT_EMAIL:''},transport)(notification);
  assert(!Object.hasOwn(messages.at(-1),'reply_to'));
});
