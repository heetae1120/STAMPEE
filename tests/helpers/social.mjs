import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import {lab} from './identity.mjs';

// A loopback OAuth issuer that redirects the browser through the real callback.
// No external connections, personal attributes or provider passwords.
export async function fixture(t){
  const codes=new Map(),tokens=new Map();
  const opts={denied:false,other:false,exchanges:0};
  let app;
  const provider=createServer(async(req,res)=>{
    const fail=()=>{res.writeHead(400);res.end()};
    const json=body=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(body))};
    const url=new URL(req.url,'http://127.0.0.1');
    const p=url.searchParams;
    if(url.pathname.endsWith('/authorize')){
      const name=p.get('client_id'),state=p.get('state'),redirect=p.get('redirect_uri');
      if(!['kakao','naver'].includes(name)||!state||!app||redirect!==app.origin+'/api/v1/auth/callback/'+name||
          p.get('code_challenge_method')!=='S256')return fail();
      const cb=new URL(redirect);
      cb.searchParams.set('state',state);
      if(opts.denied)cb.searchParams.set('error','access_denied');
      else{
        const code=randomUUID();
        codes.set(code,{name,state,redirect,challenge:p.get('code_challenge'),other:opts.other});
        cb.searchParams.set('code',code);
      }
      res.writeHead(302,{location:cb.href});return res.end();
    }
    if(req.method==='POST'&&url.pathname.endsWith('/token')){
      let data='';
      for await(const chunk of req)data+=chunk;
      const form=new URLSearchParams(data),code=form.get('code');
      const flow=codes.get(code);
      opts.exchanges++;
      codes.delete(code);
      if(!flow||form.get('client_id')!==flow.name||form.get('redirect_uri')!==flow.redirect||
          (flow.name==='naver'&&form.get('state')!==flow.state)||
          createHash('sha256').update(form.get('code_verifier')||'').digest('base64url')!==flow.challenge)
        return fail();
      const access_token=randomUUID();
      tokens.set(access_token,flow);
      return json({access_token,token_type:'Bearer',expires_in:600});
    }
    const token=req.headers.authorization?.split(' ')[1],flow=tokens.get(token);
    tokens.delete(token);
    if(!flow||url.pathname!=='/'+flow.name)return fail();
    if(flow.name==='naver')return json({resultcode:'00',response:{email:opts.email,id:flow.other?'another_member':'naver_member'}});
    if(req.method!=='GET'||p.size!==1||p.get('property_keys')!=='["has_signed_up"]')return fail();
    // Adjacent Kakao Long subjects that would collide if parsed as JS Numbers.
    return json(opts.kakaoProfile??{kakao_account:{email:opts.email},id:JSON.rawJSON(flow.other?'9007199254740992':'9007199254740993')});
  });
  await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
  t.after(()=>{provider.close();provider.closeAllConnections()});
  const origin='http://127.0.0.1:'+provider.address().port;
  app=await lab(t,origin);
  async function authorize(who,name,extra={}){
    const {url}=await app.request(who,'/auth/social',{provider:name,...extra});
    assert.equal(new URL(url).origin,origin);
    const kakao=name==='kakao';
    assert.equal(new URL(url).searchParams.get(kakao?'prompt':'auth_type'),
      extra.reauth||extra.link?(kakao?'login':'reauthenticate'):null);
    const res=await fetch(url,{redirect:'manual'});
    assert.equal(res.status,302);
    const cb=new URL(res.headers.get('location'));
    const response=await app.raw(who,'/auth/callback/'+name+cb.search);
    assert.equal(response.status,303);
    return response.headers.get('location');
  }
  async function denied(who,path,data){
    const response=await app.raw(who,path,data);
    assert([400,401,403,409,422].includes(response.status),path+' should reject with a client error, received '+response.status);
    await response.body.cancel();
  }
  return {...app,opts,authorize,denied};
}

export const body=(provider,role)=>({social:true,socialOnly:true,provider,role,service:true,privacy:true,marketing:false,version:'test-09b'});
