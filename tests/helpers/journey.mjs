import {setTimeout as sleep} from 'node:timers/promises';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {TOTP} from 'otpauth';
import {chromium,until} from './chromium.mjs';

const q=JSON.stringify;
export const widths=[320,360,375,390,412,430,768,1024,1440,1920];
export async function profile(t,lab,id,width=1440,password=randomUUID()){
  const {origin}=lab;
  // Six profiles share one loopback address. Respect the server's unmodified 300/minute budget.
  const hits=lab.hits??=[];
  const errors=[],requests=new Map(),idle=new Set();
  let lastRequest=Date.now();
  const safePath=url=>new URL(url).pathname.split('/').map(v=>v.length>20?'item':v).join('/');
  const observe=(method,p)=>{
    if(method==='Page.lifecycleEvent'&&p.name==='networkIdle')idle.add(p.loaderId);
    if(method==='Network.requestWillBeSent'&&p.request.url.startsWith(origin+'/')){
      lastRequest=Date.now();requests.set(p.requestId,safePath(p.request.url));
      if(p.request.url.startsWith(origin+'/api/'))hits.push(lastRequest);
    }
    if(method==='Network.loadingFinished')requests.delete(p.requestId);
    if(method==='Network.responseReceived'){
      const {status,url}=p.response;
      if(status>=400&&!(status===409&&url===origin+'/api/v1/auth/signup'))
        errors.push(status+' '+safePath(url));
    }
    if(method==='Network.loadingFailed'){
      if(!p.canceled&&p.errorText!=='net::ERR_ABORTED')errors.push(p.errorText+' '+(requests.get(p.requestId)??'resource'));
      requests.delete(p.requestId);
    }
    if(method==='Runtime.consoleAPICalled'&&p.type==='error')errors.push('console error');
  };
  async function pace(){
    while(hits.length&&hits[0]<Date.now()-61000)hits.shift();
    if(hits.length>=272){
      await sleep(61500-(Date.now()-hits[0]));
      await pace();
    }
  }
  const {evaluate:js,cdp,widthFits,exceptions}=await chromium(t,null,{origin,observe});
  const email=id+'@stampy.test';
  let secret;
  await cdp('Network.enable');
  await cdp('Page.setLifecycleEventsEnabled',{enabled:true});
  await cdp('Runtime.enable');
  const resize=(width,height=820)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
  await resize(width);
  const check=async(expr,label)=>{
    try{return await until(()=>js(expr),id+' · '+label)}
    catch(error){
      console.log('UI diagnostics',await js(`({
        page:location.pathname.split('/').slice(1,3).map(v=>v.length>20?'detail':v),
        steps:Array.from(document.querySelectorAll('[name]')).filter(x=>x.tagName!=='META').map(x=>x.name).slice(-20),
        state:document.querySelector('.biz-badge')?.innerText,
        notices:document.querySelectorAll('[role=alert]').length,
        http:performance.getEntriesByType('resource').filter(x=>x.responseStatus>=400).map(x=>x.responseStatus)
      })`));
      throw error;
    }
  };
  const el=selector=>'document.querySelector('+q(selector)+')';
  const has=selector=>check('!!'+el(selector),selector);
  const text=label=>check('document.body?.innerText.includes('+q(label)+')',label);
  const value=selector=>js(el(selector)+'.value');
  const click=async selector=>{await has(selector);await pace();await js(el(selector)+'.click()')};
  const open=async path=>{
    await pace();
    const u=new URL(path,origin);
    assert(u.origin===origin);
    await cdp('Page.navigate',{url:u.href});
    await check('location.pathname==='+q(u.pathname)+'&&document.readyState==="complete"','navigation');
  };
  async function mail(template){
    const link=await until(async()=>{
      const html=await readFile(lab.dir+'/start.html','utf8');
      for(const [,url,label] of html.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g))
        if(label.endsWith(' · '+email)&&url.startsWith(origin+'/confirm#'+template+'='))return url;
    },'private mail '+template);
    await open(link);
  }
  async function fields(data,root=''){
    for(const [key,v] of Object.entries(data)){
      const selector=root+' [name="'+key+'"]';
      await has(selector);
      const valid=await js(`(()=>{
        const e=${el(selector)},v=${q(v)};
        for(let node=e.parentElement;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
        if(e.type==='checkbox'){if(e.checked!==v)e.click();return e.checked===v}
        e.focus();
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,String(v));
        for(const name of ['input','change'])e.dispatchEvent(new Event(name,{bubbles:true}));
        return e.value===String(v);
      })()`);
      assert(valid,key);
    }
  }
  async function choose(label,selector='button',partial=false){
    const node=`Array.from(document.querySelectorAll(${q(selector)})).find(x=>x.getClientRects().length&&!x.disabled&&x.textContent.trim()${partial?'.includes('+q(label)+')':'==='+q(label)})`;
    await pace();
    await check('!!'+node,label);
    await js(`(()=>{const x=${node};x.scrollIntoView({block:'center',behavior:'instant'});x.click()})()`);
  }
  async function submit(action,data={}){
    const form='[data-action="'+action+'"]';
    await fields(data,form);
    await click(form+' button[type=submit]:enabled');
  }
  async function sweep(key,control){
    for(const w of widths){
      await resize(w);
      await js('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))');
      assert(await widthFits(),key+' overflow '+w);
      assert(!await js(`!!document.querySelector('a[href=""],a[href="#"]')`),key+' empty link');
      if(control){
        const visible=await js(`(()=>{
          const e=${el(control)};
          if(!e||e.disabled)return false;
          e.scrollIntoView({block:'center',behavior:'instant'});
          const r=e.getBoundingClientRect();
          return r.width>0&&r.height>0&&r.left>=-1&&r.right<=innerWidth+1&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })()`);
        assert(visible,key+' control '+w);
      }
    }
    await resize(width);
  }
  // Use the same browser session for denial checks. Account for each expected error
  // individually so that a failed UI request or unexpected response still fails the test.
  async function denied(path,status,code,body,method=body===undefined?'GET':'POST'){
    await pace();
    const url=origin+'/api/v1'+path;
    const options={method,headers:{'Content-Type':'application/json','X-Stampy':'1'},body:JSON.stringify(body)};
    const result=await js(`fetch(${q(url)},${q(options)}).then(async r=>{
      const json=await r.json();
      return [r.status,json.error?.code,'data' in json,r.headers.get('cache-control')];
    })`);
    assert.deepEqual(result,[status,code,false,'no-store'],safePath(url));
    assert.equal(errors.shift(),status+' '+safePath(url));
  }
  async function login(onLoginPage=false){
    const admin=id==='owner';
    if(!onLoginPage)await open(admin?'/admin-login':'/login');
    await submit('login',{email,password});
    if(admin){
      await has('[data-action=mfa]');
      if(!secret){
        await submit('mfa-enroll');
        await has('.auth-box output');
        secret=await js('document.querySelector(".auth-box output").textContent');
      }
      await submit('mfa',{code:new TOTP({secret}).generate()});
      await has('.ac-main');
    }
  }
  async function enroll(){
    await mail('admin');
    await submit('admin-accept',{nickname:'실습운영',password,confirm:password});
    await has('[data-action=login]');
    await login();
  }
  async function logout(){
    await open('/account');await has('[data-action=logout]');
    // Let the account page finish its private reads before revoking the session.
    await waitForIdle();
    await submit('logout');await has('[data-action=login]');
  }
  async function signup(business,nickname,full=false,code){
    await open('/signup');
    await has('.signup-options');
    const role=business?'business':'reviewer';
    const option='.signup-options a[href$='+role+']';
    if(full)await sweep('role',option);
    await click(option);
    await has('[name=confirm]');
    if(full)await sweep('signup','[data-action=signup] [type=submit]');
    const values={...(code?{code}:{}),email,password,confirm:password,privacy:true,service:true,marketing:full};
    if(full){
      await submit('signup',{...values,confirm:randomUUID()});
      await text('비밀번호 확인이 일치하지 않아요.');
      await resize(375,420);
      await js('document.querySelector("[name=confirm]").focus()');
      await fields({confirm:password});
      await js(`(()=>{const submit=document.querySelector('[data-action=signup] [type=submit]');submit.scrollIntoView({block:'center',behavior:'instant'});submit.click();submit.click()})()`);
      await resize(width);
    }else await submit('signup',values);
    await has('[data-action=resend] button[disabled]');
    if(code||full){await open('/signup');await text('가입 신청을 마치셨나요?')}
    await mail('verify');
    await submit('verify',{email,password});
    await text('가입을 완료했어요.');
    if(full){
      await open('/signup?role='+role);await submit('signup',values);
      await has('form a[href*="resend"]');
      await open('/forgot');await submit('forgot',{email});
      await text('요청을 받았어요.');
      await mail('reset');
      password=randomUUID();
      await submit('reset',{email,password,confirm:password});
      await text('변경이 완료됐어요.');
    }
    await login();
    await submit('onboard',business?{nickname,organization:'가상조직'+id}:{nickname,region:'가상구',interest:'cafe',url:'https://blog.naver.com/stampy_'+id});
    await has(business?'.biz-environment':'.rv-profile');
  }
  async function waitForIdle(){
    // Chromium can omit terminal events for speculative loads from discarded documents.
    // Require Chromium's networkIdle signal for this document and a quiet request window.
    const {frameTree}=await cdp('Page.getFrameTree');
    await until(()=>idle.has(frameTree.frame.loaderId)&&Date.now()-lastRequest>600,'pending browser request');
  }
  async function park(){
    // Let logout navigation finish loading its split bundles before taking the server offline.
    if(await js('location.href==="about:blank"'))return;
    await waitForIdle();
    await cdp('Page.navigate',{url:'about:blank'});
    await check('location.href==="about:blank"&&document.readyState==="complete"','parked');
  }
  return {js,cdp,park,denied,resize,click,has,check,text,value,open,fields,choose,submit,sweep,login,enroll,logout,signup,exceptions,errors};
}
