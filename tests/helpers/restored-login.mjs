import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {authentication} from '../../server/auth/index.mjs';
import {createAppServer} from '../../server/http.mjs';
import {chromium} from './chromium.mjs';

const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:30000}).trim();
export async function restoredLogin(t,db,c,dest,user,voucher){
 const container=process.env.STAMPY_LAB_CONTAINER||'stampy-auth-identity-db-1';
 assert.match(dest,/^stampy_test_restore_[a-f0-9]{32}$/);
 assert.equal(c.mode,'test');
 const network=docker('inspect','-f','{{range $n, $_ := .NetworkSettings.Networks}}{{$n}}{{end}}',container);
 assert.match(network,/^[a-z0-9_-]+_default$/);
 const {LAB_JWT_SECRET}=parseEnv(readFileSync('.stampy-local/compose.env','utf8'));
 assert(LAB_JWT_SECRET);
 const url=new URL(c.url);
 url.hostname=container;url.port='5432';url.pathname='/'+dest;url.search='?sslmode=disable&search_path=auth';
 const original='http://127.0.0.1:59999';
 const settings={
   GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'9999',API_EXTERNAL_URL:original,GOTRUE_SITE_URL:'http://127.0.0.1:3400',
   GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:url.href,GOTRUE_DB_NAMESPACE:'auth',
   GOTRUE_JWT_SECRET:LAB_JWT_SECRET,GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_JWT_ISSUER:original,
   GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_DISABLE_SIGNUP:'true',
   GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'false',GOTRUE_LOG_LEVEL:'error'
 };
 const id=execFileSync('docker',['run','-d','--rm','--pull=never','--network',network,'-p','127.0.0.1::9999',
   ...Object.keys(settings).flatMap(k=>['-e',k]),'supabase/gotrue:v2.177.0'],{env:{...process.env,...settings},encoding:'utf8'}).trim();
 const runtime={...c,auth:{}};
 const server=createAppServer(db,{mode:'test',runtime});
 try{
   const address=docker('port',id,'9999/tcp');
   assert.match(address,/^127\.0\.0\.1:\d+$/);
   const base='http://'+address;
   for(let i=0;i<100;i++){
     if(await fetch(base+'/health').then(r=>r.ok).catch(()=>false))break;
     await delay(100);
   }
   assert((await fetch(base+'/health')).ok);
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
   const origin=runtime.origin='http://127.0.0.1:'+server.address().port;
   // Preserve the issuer in the synthetic JWT. Only change the local socket.
   const nativeFetch=globalThis.fetch;
   let logins=0;
   const route=t.mock.method(globalThis,'fetch',(input,options)=>{
     const u=new URL(input);
     if(u.origin===original){
       if(u.pathname==='/token')logins++;
       return nativeFetch(base+u.pathname+u.search,options);
     }
     assert.equal(u.hostname,'127.0.0.1');
     return nativeFetch(input,options);
   });
   try{
     Object.assign(runtime.auth,await authentication(db,runtime));
     const {cdp,waitFor,fill,click,evaluate}=await chromium(t,null,{origin});
     await cdp('Page.navigate',{url:origin+'/login'});
     const form='[data-action=login]';
     await waitFor(form);
     await fill(form+' [name=email]',user.email);await fill(form+' [name=password]',user.password);
     await click(form+' [type=submit]');
     await waitFor('.rv-profile');
     assert(logins>0);
     const check=await evaluate(`(async()=>{
       const read=path=>fetch('/api/v1/'+path,{headers:{'X-Stampy':'1'}}).then(r=>r.json()).then(r=>r.data);
       const [auth,rewards,tracking]=await Promise.all(['auth/status','reviewer/rewards','tracking'].map(read));
       return [auth.signupEnabled,rewards.enabled,tracking.enabled,tracking.maintenance];
     })()`);
     assert.deepEqual(check,[false,false,false,true]);
     const data=await evaluate(`fetch('/api/v1/reviewer/redemptions',{headers:{'X-Stampy':'1'}}).then(r=>r.json()).then(r=>r.data?.length)`);
     assert(data>=1);
     await cdp('Page.navigate',{url:origin+'/my/redemptions'});
     await waitFor('.rv-list form button');
     await click('.rv-list form button');
     await waitFor('.rv-list strong');
     // Keep the synthetic coupon out of assertion diffs and the browser script.
     assert((await evaluate("document.querySelector('.rv-list strong').textContent"))===voucher,'restored voucher mismatch');
     assert.equal((await db.query('SELECT * FROM login_sessions WHERE account_id=$1',[user.id])).rowCount,1);
     console.log('RESTORE_BROWSER_LOGIN_OK');
   }finally{route.mock.restore()}
 }finally{
   if(server.listening)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});
   docker('stop','--time','2',id);
 }
}
