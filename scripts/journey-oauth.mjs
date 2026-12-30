// Local consent simulator. No credentials, remote hosts or user-entered callbacks.
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {config} from '../server/config.mjs';
import {callbacks} from '../server/providers.mjs';

const routes={
  kakao:{name:'카카오',authorize:'/oauth/authorize',token:'/oauth/token'},
  naver:{name:'네이버',authorize:'/oauth2.0/authorize',token:'/oauth2.0/token'}
};
const key=()=>randomBytes(32).toString('base64url');

// Keep all protocol state in this process. Taking a ticket consumes it even on failure.
function tickets(){
  const items=new Map();
  return {
    put(value,seconds){
      const now=Date.now();
      for(const [id,item] of items)if(item.until<=now)items.delete(id);
      if(items.size>=256)throw Error();
      const id=key();
      items.set(id,{until:now+seconds*1000,value});
      return id;
    },
    take(id){
      const item=items.get(id);
      items.delete(id);
      if(!item||item.until<=Date.now())throw Error();
      return item.value;
    }
  };
}

async function form(req){
  if(!/^application\/x-www-form-urlencoded(;|$)/i.test(req.headers['content-type']??''))throw Error();
  let data='';
  for await(const chunk of req){
    data+=chunk;
    if(data.length>2048)throw Error();
  }
  const fields=new URLSearchParams(data);
  if(new Set(fields.keys()).size!==fields.size)throw Error();
  return Object.fromEntries(fields);
}

function screen(css,nonce,provider,id){
  const name=routes[provider].name;
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} 로그인 실습 · STAMPEE</title>
<style nonce="${nonce}">${css}
main{margin:auto;max-width:32rem;padding:var(--s-6) var(--s-4)}
strong{display:inline-block;background:var(--demo-l);color:var(--demo-ink);border:1px solid var(--demo-bd);padding:var(--s-1) var(--s-2);font-size:var(--fs-14)}
h1{margin-top:var(--s-4)}
fieldset{margin:0;padding:0;border:0;min-width:0}
legend{font-weight:700;padding:0 0 var(--s-2)}
section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--s-2)}
label{display:flex;align-items:center;gap:var(--s-2);padding:var(--s-3);background:var(--ivory);border-radius:var(--r);border:1px solid var(--field-line);cursor:pointer}
label:has(:checked){background:var(--lav-l);border-color:var(--grape)}
input{margin:0;accent-color:var(--grape)}
.btn{margin-top:var(--s-2);padding-inline:var(--s-2);white-space:normal;line-height:1.25;box-shadow:var(--shadow)}
@media(prefers-reduced-motion:reduce){.btn,.btn:hover{transition:none;transform:none}}
</style>
<main><strong>LOCAL TEST · 이 PC에서만 사용</strong>
<h1 class="h1">${name} 로그인 실습</h1>
<p>스탬피가 만든 가상 계정이에요. 실제 ${name}에 접속하거나 개인 정보를 보내지 않아요.</p>
<form method="post" action="/consent">
<input type="hidden" name="ticket" value="${id}">
<fieldset><legend>테스트 계정 선택</legend><section>
${[1,2,3,4].map(n=>`<label><input type="radio" name="person" value="${n}" required>계정 0${n}</label>`).join('')}
</section></fieldset>
<p class="muted small">다시 로그인할 때는 같은 서비스와 번호를 선택하세요. 새 계정의 회원 유형은 스탬피에서 선택해요.</p>
<button class="btn btn-primary btn-block" name="decision" value="allow">테스트 계정 연결에 동의하고 계속</button>
<button class="btn btn-block" name="decision" value="cancel" formnovalidate>취소하고 돌아가기</button>
</form></main></html>`;
}

export async function journeyOAuth(env){
  const c=config(env);
  if(c.hosted||c.mode!=='test'||!c.journey||(!c.journey.social&&env.STAMPY_JOURNEY!=='journey')||
     Object.entries(env).some(([k,v])=>v&&/^(KAKAO_|NAVER_|TOSS_|RESEND_)/i.test(k)))throw Error('Local social preview only');
  const css=(await readFile(new URL('../app/styles/base.css',import.meta.url),'utf8')).replace(/^@font-face.*$/gm,'');
  const consents=tickets(),codes=tickets(),tokens=tickets();
  const server=createServer({requestTimeout:10000},async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('X-Content-Type-Options','nosniff');
    const json=(data,status=200)=>{
      res.writeHead(status,{'Content-Type':'application/json'});
      res.end(JSON.stringify(data));
    };
    try{
      const host='127.0.0.1:'+req.socket.localPort;
      const origin='http://'+host;
      const url=new URL(req.url,origin);
      if(req.headers.host!==host||url.origin!==origin||req.socket.remoteAddress!=='127.0.0.1')throw Error();
      const path=url.pathname;
      if(req.method==='GET'&&Object.values(routes).some(r=>r.authorize===path)){
        const p=url.searchParams;
        const provider=p.get('client_id'),state=p.get('state'),challenge=p.get('code_challenge');
        if(!Object.hasOwn(routes,provider)||routes[provider].authorize!==path||
           new Set(p.keys()).size!==p.size||p.get('response_type')!=='code'||p.get('code_challenge_method')!=='S256'||
           !/^[\w-]{43}$/.test(challenge??'')||!/^[\w-]{20,128}$/.test(state??''))throw Error();
        const redirect=c.origin+callbacks[provider];
        if(p.get('redirect_uri')!==redirect)throw Error();
        const ticket=consents.put({provider,state,redirect,challenge},300);
        const nonce=key();
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',
          'Content-Security-Policy':`default-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'nonce-${nonce}'; form-action 'self' ${c.origin}`});
        return res.end(screen(css,nonce,provider,ticket));
      }
      if(req.method==='POST'&&path==='/consent'&&req.headers.origin===origin){
        const {ticket,person,decision}=await form(req);
        const flow=consents.take(ticket);
        const result=new URL(flow.redirect);
        result.searchParams.set('state',flow.state);
        if(decision==='cancel')result.searchParams.set('error','access_denied');
        else if(decision==='allow'&&/^[1-4]$/.test(person??''))result.searchParams.set('code',codes.put({...flow,person},60));
        else throw Error();
        res.writeHead(303,{location:result.href});
        return res.end();
      }
      if(req.headers.origin)throw Error();
      if(req.method==='POST'&&Object.values(routes).some(r=>r.token===path)){
        const b=await form(req),flow=codes.take(b.code);
        if(path!==routes[flow.provider].token||b.client_id!==flow.provider||!b.client_secret||
           b.grant_type!=='authorization_code'||b.redirect_uri!==flow.redirect||
           flow.provider==='naver'&&b.state!==flow.state||
           createHash('sha256').update(b.code_verifier??'').digest('base64url')!==flow.challenge)throw Error();
        return json({access_token:tokens.put(flow,30),token_type:'bearer',expires_in:30});
      }
      if(req.method==='GET'&&/^\/(naver|kakao)$/.test(path)){
        const token=/^Bearer ([\w-]+)$/i.exec(req.headers.authorization??'')?.[1];
        const {provider,person}=tokens.take(token);
        if(path!=='/'+provider)throw Error();
        return json(provider==='kakao'?{id:900000+Number(person)}:{resultcode:'00',response:{id:'journey_'+person}});
      }
      return json({error:'not_found'},404);
    }catch{return json({error:'invalid_request'},400)}
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})};
}
