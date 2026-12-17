// Private file-based mailbox for the disposable Compose lab. Do not serve this directory.
import { mkdir, readdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { watch } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { config } from '../server/config.mjs';
import { security } from '../server/auth/security.mjs';

const c=config();
const pg=new URL(c.url);
const authOrigin='http://127.0.0.1:59999';
if(c.mode!=='test'||c.hosted||c.origin!=='http://127.0.0.1:3400'||
   pg.host!=='127.0.0.1:55433'||pg.pathname!=='/stampy_test_identity'||
   c.selected.EMAIL!=='outbox'||process.env.SUPABASE_AUTH_URL!==authOrigin)
  throw Error('로컬 인증 실습 환경에서만 실행할 수 있습니다.');

for(let n=0;;n++){
  const ready=await fetch(authOrigin+'/health',{redirect:'error',signal:AbortSignal.timeout(2000)}).catch(()=>null);
  if(ready?.ok)break;
  if(n>=45)throw Error('로컬 인증 서버가 준비되지 않았습니다.');
  await sleep(1000);
}

const inbox='.stampy-local/inbox';
const page='.stampy-local/start.html';
const owner='owner@stampy.test';
const {digest}=security(c,process.env);
// Membership preview must never open checkout, even in the local lab.
Object.assign(process.env,{PAYMENT_PROVIDER:'disabled',PAYMENT_MODE:'OFF',PAYMENT_ENABLED:'false'});
const {app,db,auth}=await import('../server/auth/local.mjs');
const setup=process.argv.includes('--owner');
const mailPattern=/^([a-f0-9-]{36})\.json$/;
await mkdir(inbox,{recursive:true,mode:0o700});

async function refresh(){
  const {rows}=await db.query(`SELECT digest,recipient,purpose FROM auth_links
    WHERE expires_at>now() AND (purpose IN ('verify','reset','change','team') OR ($1 AND purpose='admin'))
    ORDER BY expires_at DESC`,[setup]);
  const active=new Map(rows.map(row=>[row.digest,row]));
  const links=[];
  for(const file of active.size?await readdir(inbox):[]){
    // Ignore tests in separate schemas, partial files and expired or redeemed invitations.
    if(!mailPattern.test(file))continue;
    const mail=await readFile(inbox+'/'+file,'utf8').then(JSON.parse).catch(()=>null);
    const token=mail?.link?.split('=')[1];
    if(!token||!/^[a-f0-9]{64}$/.test(token))continue;
    const row=active.get(digest(token));
    if(!row||row.recipient!==mail.to||row.purpose!==mail.template)continue;
    if(!/^[a-z0-9_+.-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(row.recipient))continue;
    const label={admin:row.recipient===owner?'최고 관리자 비밀번호 설정':'운영자 초대',verify:'회원 이메일 인증',
      reset:'비밀번호 재설정',change:'변경할 이메일 인증',team:'브랜드 담당자 초대'}[row.purpose];
    links.push(`<li><a href="${c.origin}/confirm#${row.purpose}=${token}">${label} · ${row.recipient}</a></li>`);
  }
  const temp=page+'.'+randomUUID();
  try{
    await writeFile(temp,`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>스탬피 테스트 수신함</title>
<style>body{max-width:42em;margin:3em auto;padding:0 1em;font:16px/1.65 system-ui;word-break:keep-all;overflow-wrap:anywhere}a{display:inline-block;padding:8px 0}nav{display:flex;flex-wrap:wrap;gap:24px}</style>
<h1>스탬피 테스트 수신함</h1>
<p>이 파일은 이 PC에서만 사용하고 공유하지 마세요. 가입 후 파일을 새로고침하면 인증 링크가 표시됩니다. 다른 계정을 시험하기 전에 로그아웃하세요.</p>
<nav><a href="${c.origin}/signup">회원가입</a><a href="${c.origin}/login">회원 로그인</a><a href="${c.origin}/admin-login">관리자 로그인</a><a href="${c.origin}/admin/members">가입 회원 보기</a></nav>
<h2>사용할 수 있는 링크</h2>${links.length?'<ul>'+links.join('')+'</ul>':'<p>대기 중인 링크가 없습니다.</p>'}
<p>초대는 24시간, 이메일 인증·변경은 30분, 비밀번호 재설정은 15분 동안 유효합니다. 관리자는 비밀번호를 설정한 뒤 첫 로그인에서 인증 앱을 등록하세요.</p></html>`,{mode:0o600,flag:'wx'});
    await rename(temp,page);
  }finally{await rm(temp,{force:true})}
}

try{
  if(setup){
    const existing=await db.query(`SELECT 1 FROM members WHERE role='admin'
      UNION ALL SELECT 1 FROM auth_links WHERE purpose='admin' AND expires_at>now() LIMIT 1`);
    if(!existing.rowCount)await auth.bootstrap(owner);
    else console.log('기존 관리자 또는 유효한 초대를 유지합니다.');
  }
  await refresh();
  console.log('이 PC에서 .stampy-local/start.html 파일을 여세요. 링크가 들어 있어 공유하면 안 됩니다.');
  let timer;
  let pending=Promise.resolve();
  const update=()=>{
    pending=pending.then(refresh).catch(()=>console.error('테스트 수신함을 갱신하지 못했습니다.'));
  };
  const watcher=watch(inbox,()=>{clearTimeout(timer);timer=setTimeout(update,250)});
  // Expiry and redemption do not change the files.
  const poll=setInterval(update,15000);
  const stop=async()=>{
    clearInterval(poll);clearTimeout(timer);watcher.close();
    await pending;
    await rm(page,{force:true});
  };
  app.once('close',stop);
}catch(error){
  app.close();await db.close();
  throw error;
}
