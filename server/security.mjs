import {trading} from './commerce/gateway.mjs';
import {requireThat} from './validation.mjs';

export function log(event,mode,requestId){
  // Never forward provider errors, user payloads, headers or arbitrary URLs.
  console.error(JSON.stringify({at:new Date().toISOString(),event,mode,requestId,
    version:/^[a-f0-9]{7,40}$/.test(process.env.BUILD_VERSION)?process.env.BUILD_VERSION:undefined}));
}
export function perimeter(runtime){
  const {mapKey}=runtime;
  const toss=trading(runtime.mode,runtime.gateway)&&runtime.gateway.mode!=='MOCK'?' https://*.tosspayments.com':'';
  const maps=mapKey?' https://*.map.naver.com https://*.pstatic.net':'';
  const buckets=new Map();
  return (req,res,url)=>{
    const {origin}=runtime;
    res.setHeader('Strict-Transport-Security','max-age=31536000');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(self)');
    res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; script-src 'self'"+maps+toss+"; connect-src 'self'"+maps+toss+"; frame-src 'self'"+toss);
    requireThat(req.headers.host===new URL(origin).host && url.origin===origin &&
      (!req.headers.origin||req.headers.origin===origin),'허용되지 않은 출처예요.',403,'ORIGIN');
    if(!url.pathname.startsWith('/api/'))return;
    const ip=req.socket.remoteAddress;
    const now=Date.now();
    if(buckets.size>10000)for(const [k,v] of buckets)if(v.until<=now)buckets.delete(k);
    if(!buckets.has(ip)||buckets.get(ip).until<=now){
      requireThat(buckets.size<=10000,'잠시 후 다시 시도하세요.',429,'RATE_LIMIT');
      buckets.set(ip,{count:0,until:now+60000});
    }
    requireThat(++buckets.get(ip).count<=300,'잠시 후 다시 시도하세요.',429,'RATE_LIMIT');
  };
}
