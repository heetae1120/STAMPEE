import {inboxPrefix} from '../../server/auth/provider.mjs';
import {paymentGateway} from '../../server/commerce/gateway.mjs';
import {randomUUID} from 'node:crypto';
import {readFile,readdir,stat} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {TOTP} from 'otpauth';
import {config} from '../../server/config.mjs';
import {authentication} from '../../server/auth/index.mjs';
import {createAppServer} from '../../server/http.mjs';
import {isolated} from './postgres.mjs';
import {draftFor} from './server.mjs';

export const signup=(role='reviewer')=>{
  const password=randomUUID();
  return {role,email:randomUUID()+'@example.test',password,confirm:password,service:true,privacy:true,version:'test-09b'};
};
export async function inbox(address,template){
  const dir='.stampy-local/inbox/';
  const messages=[];
  for(const file of await readdir(dir)){
    if(!file.startsWith(inboxPrefix))continue;
    const m=JSON.parse(await readFile(dir+file,'utf8'));
    if(m.template===template&&m.to===address)messages.push({...m,mtime:(await stat(dir+file)).mtimeMs});
  }
  const mail=messages.sort((a,b)=>b.mtime-a.mtime)[0];
  assert(mail,'Missing local message');
  return {link:mail.link,token:mail.link.split('=')[1]};
}
export async function lab(t,mock,trial=false,campaigns=false){
  // node:test after hooks run in registration order. Drain HTTP queries
  // before closing the pool and taking DROP SCHEMA locks.
  let server;
  t.after(()=>server?.listening?new Promise(resolve=>{
    server.close(()=>resolve());
    // Chromium may have opened speculative sockets without sending HTTP.
    server.closeIdleConnections();
    const timer=setTimeout(()=>server.closeAllConnections(),3000);
    timer.unref();
    server.once('close',()=>clearTimeout(timer));
  }):undefined);
  const db=await isolated(t,{mode:"test"}),runtime=config();
  const base=Date.now();
  const at=h=>new Date(base+h*3600000).toISOString(),clock={now:new Date(base)};
  const errors=[];
  runtime.gateway=paymentGateway(db,{...runtime,selected:{...runtime.selected,PAYMENT:'mock'}},{PAYMENT_MODE:'MOCK',PAYMENT_ENABLED:'true'});
  runtime.auth={};
  server=createAppServer(db,{mode:'test',runtime,clock:()=>clock.now,reportError:e=>errors.push(e.code??e.name)});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=runtime.origin='http://127.0.0.1:'+server.address().port;
  Object.assign(runtime.auth,await authentication(db,runtime,{mock,trial,env:{...process.env,KAKAO_TRIAL_CAMPAIGNS:String(campaigns)}}));
  t.after(()=>assert.deepEqual(errors,[]));
  const cookies={};
  const raw=async(who,path,body,headers={},method=body===undefined?'GET':'POST')=>{
    const jar=cookies[who]??={};
    const cookie=Object.entries(jar).map(([k,v])=>k+'='+v).join('; ');
    const response=await fetch(origin+'/api/v1'+path,{method,redirect:'manual',body:JSON.stringify(body),
      headers:{origin,'X-Stampy':'1','content-type':'application/json',cookie,...headers}});
    for(const v of response.headers.getSetCookie()){
      assert.match(v,/Path=\/; HttpOnly; SameSite=Lax/);
      const [k,value]=v.split(';')[0].split('=');
      jar[k]=value;
    }
    return response;
  };
  const request=async(who,path,body,expected=200,method)=>{
    const res=await raw(who,path,body,{},method);
    const result=await res.json();
    assert.equal(res.status,expected,path.split('?')[0]+' '+(result.error?.code||'')+' '+errors.join());
    return result.data??result.error;
  };
  const member=async(who,role='reviewer',b=signup(role))=>{
    await request(who,'/auth/signup',b);
    const {token}=await inbox(b.email,'verify');
    await request(who,'/auth/verify',{...b,token});
    await request(who,'/auth/login',b);
    await request(who,'/auth/onboard',{nickname:who,organization:who,region:'서울',categories:['cafe']});
    return {...b,...await request(who,'/me')};
  };
  const admin=async(who='ops',b=signup(),invite=true)=>{
    if(invite)await runtime.auth.bootstrap(b.email);
    await request(who,'/auth/admin-accept',{...b,token:(await inbox(b.email,'admin')).token,nickname:who});
    await request(who,'/auth/login',{...b,admin:true});
    await request(who,'/admin/console/inbox',undefined,403);
    const {seed}=await request(who,'/auth/mfa-enroll',{});
    const totp=new TOTP({secret:seed});
    await request(who,'/auth/mfa',{code:'wrong'},403);
    const code=totp.generate();
    await request(who,'/auth/mfa',{code});
    await request(who,'/auth/mfa',{code},403);
    return {...b,...await request(who,'/me'),totp};
  };
  return {expectedError:code=>assert.equal(errors.shift(),code),db,runtime,at,clock,origin,raw,request,cookies,member,admin,draft:draftFor(at)};
}
