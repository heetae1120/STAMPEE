import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {config} from '../server/config.mjs';
import {isolated} from './helpers/postgres.mjs';
import {chromium,until} from './helpers/chromium.mjs';
import {lab,inbox,signup} from './helpers/identity.mjs';

const widths=[320,375,390,430,768,1024,1440,1920];
async function visit(browser,origin,path,selector){
  const url=new URL(path,origin);
  await browser.cdp('Page.navigate',{url:url.href});
  await until(()=>browser.evaluate('document.readyState==="complete"&&location.pathname==='+JSON.stringify(url.pathname)),'page navigation');
  await browser.waitFor(selector);
}
async function submit(browser,action,fields={}){
  const form='[data-action="'+action+'"]';
  await browser.waitFor(form);
  for(const [key,value] of Object.entries(fields)){
    const input=form+' [name="'+key+'"]';
    if(value===true)await browser.click(input);
    else await browser.fill(input,value);
  }
  await browser.click(form+' [type=submit]');
}

test('Chromium signup, email step, login and account at eight widths with no browser credential storage',async t=>{
  const {origin,db}=await lab(t);
  const browser=await chromium(t,null,{origin});
  async function sweep(name){
    for(const width of widths){
      await browser.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<768});
      await browser.evaluate('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(true))))');
      assert(await browser.widthFits(),name+' '+width);
    }
  }
  await visit(browser,origin,'/signup','.signup-options');
  await sweep('role');
  await browser.click('.signup-options a[href$=business]');
  await browser.waitFor('[name=confirm]');
  await sweep('business');
  await visit(browser,origin,'/signup?role=reviewer','[name=confirm]');
  await sweep('reviewer');
  await browser.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:690,deviceScaleFactor:1,mobile:true});
  const {email,password}=signup();
  const credentials={email,password};
  await submit(browser,'signup',{...credentials,confirm:randomUUID(),privacy:true,service:true});
  await browser.waitFor('form [role=alert]');
  await submit(browser,'signup',{confirm:password});
  await browser.waitFor('[data-action=resend] button[disabled]');
  const old=await inbox(email,'verify');
  await db.exec("UPDATE auth_links SET expires_at=now()-interval '30 seconds'");
  await visit(browser,origin,old.link,'[data-action=verify]');
  assert.equal(await browser.evaluate('location.hash.length'),0);
  await submit(browser,'verify',credentials);
  await browser.waitFor('form a[href*="resend"]');
  await browser.click('form a[href*="resend"]');
  await submit(browser,'resend',{email});
  await browser.waitFor('.auth-box [role=status]');
  const fresh=await inbox(email,'verify');
  await visit(browser,origin,fresh.link,'[data-action=verify]');
  await sweep('verify');
  await submit(browser,'verify',credentials);
  await browser.waitFor('[data-action=login]');
  await sweep('login');
  await submit(browser,'login',credentials);
  await submit(browser,'onboard',{nickname:'검수회원'});
  await browser.waitFor('.rv-profile');
  await visit(browser,origin,'/account','[data-action=logout-all]');
  await sweep('account');
  assert.equal(await browser.evaluate('localStorage.length'),0);
  assert.equal(await browser.evaluate('document.cookie.includes("stampy_sid")'),false);
  await submit(browser,'logout');
  await browser.waitFor('[data-action=login]');
  await browser.evaluate('document.fonts.ready.then(()=>true)');
  await browser.closeBrowser();
  assert.deepEqual(browser.exceptions,[]);
});

// A separate OS process for every start. Share only the disposable schema and
// the persistent Chromium profile. Never export a cookie or inject one via CDP.
async function start(schema){
  assert.match(schema,/^qa_[0-9a-f]+$/);
  assert.equal(config().mode,'test');
  const child=spawn(process.execPath,['--input-type=module','-e',`
    import {config} from './server/config.mjs';
    import {postgres} from './server/postgres.mjs';
    import {createAppServer} from './server/http.mjs';
    import {attachAuth} from './server/providers.mjs';
    const runtime=config(), db=postgres(runtime,process.env.QA_SCHEMA);
    if(runtime.mode!=='test')throw Error('isolated database required');
    runtime.auth={};
    const server=createAppServer(db,{runtime,mode:'test'});
    const captured=runtime.auth;
    server.listen(0,'127.0.0.1',async()=>{
      runtime.origin='http://127.0.0.1:'+server.address().port;
      Object.assign(captured,await attachAuth(db,runtime));
      process.send(runtime.origin);
    });`],{env:{...process.env,QA_SCHEMA:schema},stdio:['ignore','ignore','ignore','ipc']});
  try{
    const [origin]=await once(child,'message',{signal:AbortSignal.timeout(12000)});
    return {origin,stop:async()=>{if(child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill();await exited}}};
  }catch(e){child.kill();throw e}
}

test('fresh Chromium and Node processes resume only an unrevoked database session after restarts',async t=>{
  const db=await isolated(t,{mode:'test'});
  const {rows:[{schema}]}=await db.query('SELECT current_schema() AS schema');
  const profile=await mkdtemp(join(tmpdir(),'stampy-reopen-'));
  t.after(()=>rm(profile,{recursive:true,force:true,maxRetries:10}));
  const b=signup();
  // Create a real member using the same GoTrue instance with direct signups disabled.
  const {authentication}=await import('../server/auth/index.mjs');
  const auth=await authentication(db,config());
  const request=(action,body)=>auth.request({method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{}},
    {appendHeader(){}},action,body,randomUUID());
  await request('signup',b);
  await request('verify',{...b,token:(await inbox(b.email,'verify')).token});
  for(const stage of ['sign in','resume','revoked'])await t.test(stage,async sub=>{
    const {origin,stop}=await start(schema);
    sub.after(stop);
    const browser=await chromium(sub,null,{origin,profile});
    if(stage==='sign in'){
      await visit(browser,origin,'/login','[data-action=login]');
      await submit(browser,'login',{email:b.email,password:b.password});
      await submit(browser,'onboard',{nickname:'재시작확인'});
      await browser.waitFor('.rv-profile');
    }else if(stage==='resume'){
      await visit(browser,origin,'/my','.rv-profile');
      assert(await browser.evaluate('document.body.innerText.includes("재시작확인")'));
      await visit(browser,origin,'/account','[data-action=logout-all]');
      await submit(browser,'logout-all');
      await browser.waitFor('[data-action=login]');
    }else{
      await browser.cdp('Page.navigate',{url:origin+'/my'});
      await browser.waitFor('[data-action=login]');
      assert.equal(await browser.evaluate('location.pathname'),'/login');
    }
    assert.deepEqual(browser.exceptions,[]);
    await browser.closeBrowser();
  });
});
