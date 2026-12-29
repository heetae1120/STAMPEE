// This host never mounts the API, auth middleware, a scheduler or database.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {supportEmail} from './support-contact.mjs';

export async function standby(env){
  const email=supportEmail(env);
  if(!email||env.STAMPEE_STANDBY!=='true'||env.APP_BASE_URL!=='https://stampee.co.kr'||
     ['PUBLIC_SIGNUP_ENABLED','PUBLIC_SOCIAL_SIGNUP_ENABLED','FREE_RECRUITMENT_ENABLED','AUTH_SEND_ENABLED',
      'PAYMENT_ENABLED','TRANSACTION_SEND_ENABLED'].some(k=>env[k]!=='false')||
     env.PAYMENT_MODE!=='OFF'||Object.entries(env).some(([k,v])=>v&&/^(DATABASE_URL|SUPABASE_|TOSS_|RESEND_|KAKAO_|NAVER_|SESSION_SECRET|ENCRYPTION_KEY)/.test(k)))
    throw Error('Invalid standalone configuration');
  const {Standby}=await import('../dist/standby/page.mjs');
  const page='<!doctype html><html lang="ko"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>STAMPEE 스탬피 · 오픈 준비 중</title><meta name="robots" content="noindex,nofollow">'+
    '<link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/standby.css"></head><body>'+
    renderToStaticMarkup(createElement(Standby,{email}))+'</body></html>';
  const paths=new Map([['/',['text/html; charset=utf-8',page]],
    ['/api/v1/health',['application/json',JSON.stringify({data:{status:'ok',mode:'standby',database:0}})]],
    ['/robots.txt',['text/plain','User-agent: *\nDisallow: /\n']]]);
  for(const file of ['standby.css','favicon.svg',...['gasoekone','archivoblack','pretendard'].flatMap(f=>[f+'.woff2',f+'.txt'])]){
    const type={'css':'text/css','svg':'image/svg+xml','woff2':'font/woff2','txt':'text/plain'}[file.split('.')[1]];
    paths.set('/'+file,[type,await readFile(new URL('../dist/standby/'+file,import.meta.url))]);
  }
  // Leave all cookies, MFA and Kakao callbacks on the original account host.
  // No request header, query string, or user-provided destination is forwarded.
  const memberDestinations=new Map([
    ['/members/brand','https://stampy-staging.onrender.com/business/campaigns/new?entry=member'],
    ['/members/premier','https://stampy-staging.onrender.com/admin/premier']
  ]);
  return createServer((req,res)=>{
    const path=req.url.split('?')[0],asset=paths.get(path);
    const destination=memberDestinations.get(path);
    if(destination&&['GET','HEAD'].includes(req.method)){
      res.writeHead(303,{Location:destination+'#','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'X-Robots-Tag':'noindex, nofollow'});
      return res.end();
    }
    const status=!['GET','HEAD'].includes(req.method)?405:asset?200:404;
    res.writeHead(status,{'Content-Type':status===200?asset[0]:'text/plain',
      'Content-Security-Policy':"default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
      'Cache-Control':status===200&&path.endsWith('.woff2')?'public, max-age=86400':'no-store'});
    res.end(status===200?asset[1]:'');
  });
}
