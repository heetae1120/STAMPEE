import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID,createHash} from 'node:crypto';
import {lab,signup} from './helpers/identity.mjs';

// Loopback OAuth server only. Test ids contain no email or phone fields.
async function fixture(t){
  const codes=new Map(),tokens=new Map();
  const server=createServer(async(req,res)=>{
    const json=(body,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body))};
    if(req.method==='POST'){
      let text='';
      for await(const part of req)text+=part;
      const form=new URLSearchParams(text);
      const code=form.get('code'),flow=codes.get(code);
      codes.delete(code);
      if(!flow||form.get('redirect_uri')!==flow.redirect||form.get('client_id')!==flow.name||
        form.get('grant_type')!=='authorization_code'||!form.get('client_secret')||
        (flow.name==='naver'&&flow.state!==form.get('state'))||
        createHash('sha256').update(form.get('code_verifier')||'').digest('base64url')!==flow.challenge)
        return json({error:'invalid_grant'},400);
      if(flow.scenario==='down')return json({},503);
      const access_token=randomUUID();
      if(flow.scenario!=='invalid')tokens.set(access_token,flow);
      return json({access_token,token_type:'bearer',expires_in:flow.name==='naver'?'3600':600});
    }
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.endsWith('authorize')){
      const p=url.searchParams;
      const code=randomUUID();
      codes.set(code,{name:p.get('client_id'),challenge:p.get('code_challenge'),redirect:p.get('redirect_uri'),
        state:p.get('state'),scenario:p.get('scenario')});
      return json({code});
    }
    const flow=tokens.get(req.headers.authorization?.split(' ')[1]);
    if(!flow)return json({},401);
    if(flow.scenario==='bad')return json({resultcode:'00',response:{}});
    return json(flow.name==='naver'?{resultcode:'00',response:{id:'naver_test'}}:{id:123456});
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const mock='http://127.0.0.1:'+server.address().port;
  const ctx=await lab(t,mock);
  async function begin(who,name,scenario,login={}){
    const {url}=await ctx.request(who,'/auth/social',{provider:name,...login});
    const u=new URL(url);
    assert.equal(u.origin,mock);
    assert.equal(u.searchParams.get('code_challenge_method'),'S256');
    u.searchParams.set('scenario',scenario);
    const {code}=await (await fetch(u)).json();
    const cb=new URL(u.searchParams.get('redirect_uri'));
    assert.equal(cb.origin,ctx.origin);
    assert.equal(cb.pathname,'/api/v1/auth/callback/'+name);
    const state=u.searchParams.get('state');
    return {code,callback:async(params={},as=who)=>{
      const response=await ctx.raw(as,'/auth/callback/'+name+'?'+new URLSearchParams({code,state,...params}));
      assert.equal(response.status,303);
      return response.headers.get('location');
    }};
  }
  return {...ctx,begin};
}
for(const name of ['kakao','naver']){
  test(name+' mock OAuth code flow, explicit linking and replay rejection',async t=>{
    const {request:r,db,begin,member}=await fixture(t);
    const fail='/login?social=error';
    const attempt=await begin('a',name);
    assert.equal(await attempt.callback({state:randomUUID()}),fail);
    assert.equal(await attempt.callback({},'b'),fail);
    await db.exec('UPDATE oauth_flows SET expires_at=now()');
    assert.equal(await attempt.callback(),fail);
    assert.equal(await (await begin('a',name)).callback({error:'access_denied'}),fail);
    for(const scenario of ['invalid','down','bad'])
      assert.equal(await (await begin('a',name,scenario)).callback(),fail);
    assert.equal((await db.query('SELECT * FROM members')).rowCount,0);
    const first=await begin('a',name);
    assert.equal(await first.callback(),'/signup');
    const a=await member('a','reviewer',{...signup(),social:true});
    await r('a','/auth/logout',{});
    assert.equal(await first.callback(),fail);
    assert.equal(await (await begin('a',name)).callback({code:first.code}),fail);
    assert.equal(await (await begin('a',name)).callback(),'/my');
    assert.equal((await r('a','/me')).id,a.id);
    const b=await member('b');
    const link=()=>begin('b',name,'ok',{password:b.password,link:true});
    assert.equal(await (await link()).callback(),fail);
    await r('a','/auth/unlink',{provider:name,current:'wrong'},401);
    await r('a','/auth/unlink',{provider:name,current:a.password});
    await r('a','/auth/login',a);
    assert.equal(await (await link()).callback(),'/account');
    assert.equal((await r('b','/auth/account')).social[0].provider,name);
    assert.equal((await db.query('SELECT * FROM members')).rowCount,2);
  });
}

