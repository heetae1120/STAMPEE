import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { openDatabase, seed } from '../../server/db.mjs';
import { createAppServer } from '../../server/http.mjs';

export async function until(check,label){
 for(let i=0;i<120;i++){
   // A cross-document navigation can destroy the execution context between
   // read-only polls. Retry only the observation, never a submit or a click.
   try{
     const value=await check();
     if(value)return value;
   }catch(error){
     if(!/^(Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id)/.test(error.message))throw error;
   }
   await delay(75);
 }
 assert.fail(label);
}
// `existing.origin` drives a server the test already started (for example tests/helpers/server.mjs with a test clock).
export async function chromium(t,prepare,existing){
 const chrome=process.env.STAMPY_CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe';
 assert(existsSync(chrome),'set STAMPY_CHROME to the Chromium executable');
 const profile=existing?.profile??await mkdtemp(join(tmpdir(),'stampy-browser-'));
 const db=existing?null:await openDatabase('memory://');
 const errors=[];
 const server=existing?null:createAppServer(db,{mode:'test',reportError:e=>errors.push(e.message)});
 let browser, socket;
 t.after(async()=>{
   socket?.close();
   // A signalled Chromium process has a null exitCode but already emitted exit.
   if(browser?.pid&&browser.exitCode===null&&browser.signalCode===null){
     const stopped=once(browser,'exit');browser.kill();await stopped;
   }
   if(server?.listening)await new Promise(resolve=>server.close(resolve));
   await db?.close();
   if(!existing?.profile)await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200});
 });
 if(!existing){
   await seed(db);
   if(prepare)await prepare(db);
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 }
 const origin=existing?existing.origin:'http://127.0.0.1:'+server.address().port;
 // A reused profile can still advertise the previous, now closed debugging port.
 if(existing?.profile)await rm(join(profile,'DevToolsActivePort'),{force:true});
 // Browser extensions can inject scripts and console errors even into a fresh QA profile.
 browser=spawn(chrome,['--headless=new','--disable-extensions','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
 const port=await until(async()=>(await readFile(join(profile,'DevToolsActivePort'),'utf8').catch(()=>'' )).split('\n')[0],'Chromium connection');
 // The browser can publish its debugging port before the initial page exists.
 const target=await until(async()=>{
   const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
   return tabs.find(tab=>tab.type==='page'&&tab.webSocketDebuggerUrl);
 },'Chromium page target');
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await once(socket,'open');
 const pending=new Map();
 const exceptions=[];
 let seq=0;
 socket.addEventListener('message',e=>{
   const message=JSON.parse(e.data);
   if(message.method)existing?.observe?.(message.method,message.params);
   if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.text);
   const callback=pending.get(message.id);
   if(callback){pending.delete(message.id);callback(message);}
 });
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{
   const id=++seq;
   pending.set(id,message=>message.error?reject(Error(message.error.message)):resolve(message.result));
   socket.send(JSON.stringify({id,method,params}));
 });
 async function evaluate(expression){
   const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
   if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
   return result.result.value;
 }
 const has=selector=>evaluate('Boolean(document.querySelector('+JSON.stringify(selector)+'))');
 const waitFor=async selector=>{
   try{return await until(()=>has(selector),selector)}
   catch(error){
     console.error('Page readiness',await evaluate(`({state:document.readyState, dom:document.body?.children.length,
       scripts:document.scripts.length, app:document.querySelector('#root')?.children.length,
       alert:!!document.querySelector('[role=alert]'), fonts:document.fonts.status,
       pending:document.querySelectorAll('[aria-busy=true]').length,
       statuses:performance.getEntriesByType('resource').map(r=>r.responseStatus).filter(v=>v>=400)})`),exceptions);
     throw error;
   }
 };
 const click=selector=>evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
 const widthFits=()=>evaluate('document.documentElement.scrollWidth <= innerWidth + 1');
 const fill=(selector,value)=>evaluate('document.querySelector('+JSON.stringify(selector)+').value='+JSON.stringify(value));
 const mount=existing?.mount ?? '/STAMPY';
 const open=async path=>{
   await cdp('Page.navigate',{url:origin+mount+path});
   await until(()=>evaluate('location.pathname === '+JSON.stringify(mount+path.split('?')[0])+' && document.readyState === "complete"'),path);
 };
 const api=(path,body)=>evaluate('fetch('+JSON.stringify('/api/v1'+path)+',{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify('+JSON.stringify(body)+')}).then(async r=>{if(!r.ok)throw Error(await r.text());return (await r.json()).data})');
 await cdp('Runtime.enable');
 await cdp('Page.enable');
 // DevToolsActivePort can be published while a fresh profile still replaces
 // the initial target, cancelling outstanding scripts, fonts and HTTP requests.
 // Settle the empty tab before the first navigation. No application retries.
 await until(()=>evaluate('document.readyState==="complete" && performance.now()>=650'),'initial Chromium tab');
 async function closeBrowser(){
   // Headless Chrome may terminate the DevTools socket before replying to
   // Browser.close. The process must exit successfully to prove a full restart.
   const stopped=once(browser,'exit',{signal:AbortSignal.timeout(12000)});
   await Promise.race([cdp('Browser.close'),stopped]);
   const [code]=await stopped;
   assert.equal(code,0,'Chromium must finish writing the profile');
 }
 return {closeBrowser,api,cdp,click,evaluate,fill,has,open,waitFor,widthFits,errors,exceptions};
}
