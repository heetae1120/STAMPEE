// Optional entrypoint for an existing Render web service. No database, jobs, credentials or auth APIs.
import {createServer} from 'node:http';
import {readFile,readdir,lstat} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {pagesMapConfig,publicMapId} from './pages-map-config.mjs';

const root='.stampy-local/catalog';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css',
  '.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp',
  '.woff':'font/woff','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.gif':'image/gif'};
export function assertCatalog(env) {
  const branches=new Map([['https://stampee.co.kr','main'],['https://dev.stampee.co.kr','develop']]);
  if (!branches.has(env.APP_BASE_URL)||branches.get(env.APP_BASE_URL)!==env.RENDER_GIT_BRANCH||
     env.IS_PULL_REQUEST==='true'||env.PAYMENT_MODE!=='OFF'||
     ['PAYMENT_ENABLED','PUBLIC_SIGNUP_ENABLED','PUBLIC_SOCIAL_SIGNUP_ENABLED','FREE_RECRUITMENT_ENABLED',
      'AUTH_SEND_ENABLED','TRANSACTION_SEND_ENABLED'].some(k=>env[k]!=='false')||
     Object.entries(env).some(([k,v])=>v&&/^(DATABASE_URL|SUPABASE_|RESEND_|SESSION_SECRET|ENCRYPTION_KEY|NAVER_CLIENT|NAVER_MAP_CLIENT_SECRET|KAKAO_|TOSS_)/.test(k)))
    throw Error('Invalid isolated catalog environment');
}

export async function catalogServer(env) {
  assertCatalog(env);
  const id=publicMapId(env.NAVER_MAP_CLIENT_ID);
  const legacy=new Map([
    ['/members/brand','https://stampy-staging.onrender.com/business/campaigns/new?entry=member#'],
    ['/members/premier','https://stampy-staging.onrender.com/admin/premier#']
  ]);
  const files=new Map();
  for (const path of await readdir(root,{recursive:true})) {
    const file=join(root,path);
    if(types[extname(path)] && (await lstat(file)).isFile()) files.set('/'+path,file);
  }
  if (!files.has('/index.html')||!files.has('/assets/app/main.js')) throw Error('Missing catalog build');
  return createServer(async (req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('Cache-Control','no-cache');
    if (!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
    const path=req.url.split('?')[0];
    if(legacy.has(path)){
      res.writeHead(303,{Location:legacy.get(path),'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
      return res.end();
    }
    if (path==='/api/v1/health'){
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({data:{status:'ok',mode:'catalog',database:0}}));
    }
    const key=files.has(path)?path:(path.endsWith('/')?path:path+'/')+'index.html';
    const file=files.get(key);
    if(!file){res.writeHead(404);return res.end()}
    try{
      const body=key==='/assets/map-config.js'&&id?pagesMapConfig(id):await readFile(file);
      res.writeHead(200,{'Content-Type':types[extname(key)]});
      res.end(body);
    }catch{res.writeHead(500);res.end()}
  });
}

if(import.meta.main){
  const server=await catalogServer(process.env);
  server.listen(Number(process.env.PORT||3000),process.env.RENDER==='true'?'0.0.0.0':'127.0.0.1');
}
