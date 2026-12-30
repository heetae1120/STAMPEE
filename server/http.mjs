import {failureSeries,recordFailure} from './operation-health.mjs';
import {transientDatabaseError} from './postgres.mjs';
import {campaignTime,campaignRoute} from './journey.mjs';
import {receiveMail} from './auth/receipts.mjs';
import {authorized} from './activation.mjs';
import {reserve} from './intents.mjs';
import {state,consent,receive} from './measurement.mjs';
import {publicReader,searchable,inventory,canIndex,robots,sitemap,presentation,renderPublic} from './search.mjs';
import {webhook} from './commerce/payments.mjs';
import {commerceRoutes} from './commerce/routes.mjs';
import {complianceRoutes} from './compliance/routes.mjs';
import {access} from './compliance/common.mjs';
import {perimeter} from './security.mjs';
import {supportEmail} from './support-contact.mjs';
import {probeSite,confirmReceipt} from './auth/mail-probe.mjs';
import {probePage} from './auth/mail-probe-page.mjs';

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { identities, adminIdentities } from './db.mjs';
import { guardedPath, legacyPermission, loadAdminAccess, requirePermission } from './admin-permissions.mjs';
import { registerAdminConsoleRoutes } from './admin-console.mjs';
import { getCampaign, moveCampaign, publicCampaigns, publicDetail, refreshStates, writeCampaign } from './campaigns.mjs';
import { apply, cancelApplication, decideApplications, applicationNote, updateExperience, submitReview, moderate, adjustStamps, reminders } from './workflow.mjs';
import { activity, manageList, manageDetail, report, overview } from './queries.mjs';
import { HttpError, requireThat, uuid } from './validation.mjs';
import { one } from './records.mjs';
import { registerReviewerRoutes } from './reviewer.mjs';
import { registerBusinessRoutes } from './business.mjs';
import { AfterCommit, FileResult } from './http-results.mjs';
import { registerBusinessAnalyticsRoutes } from './analytics/business.mjs';
import { registerReviewerAnalyticsRoutes } from './analytics/reviewer.mjs';
import { registerReportRoutes } from './reports/reports.mjs';
import { STICKERS } from '../app/data/catalog.ts';

const hash=token=>createHash('sha256').update(token).digest('hex');
const methods=new Set(['GET','POST','PATCH']);
const routes=[];
function route(method,pattern,fn,auth=true,permission) { routes.push({method,pattern,fn,auth,permission}); }
const staticFiles=new Map([['js','text/javascript'],['css','text/css'],['svg','image/svg+xml'],['png','image/png'],
  ['webp','image/webp'],['jpg','image/jpeg'],['jpeg','image/jpeg'],['woff2','font/woff2']]);
const shellPaths=/^\/(?:|about|how-it-works|explore|experiences(?:\/[a-z0-9-]+)?|rewards(?:\/[a-z0-9-]+)?|brands|faq|policies|checkout\/(?:success|fail)|login|signup|forgot|account|confirm|admin-login|onboarding|my(?:\/[a-z0-9-]+)*|admin(?:\/[a-z0-9-]+)*|styleguide|campaign-ops|business(?:\/[a-z0-9-]+)*)(?:\/)?$/;
async function readBody(req,limit=64*1024,raw=false) {
  if(!String(req.headers['content-type']).startsWith('application/json'))throw new HttpError(415,'CONTENT_TYPE','JSON 요청이 필요해요.');
  const chunks=[];
  let size=0;
  for await (const chunk of req){
    size+=chunk.length;
    if(size>limit)throw new HttpError(413,'BODY_TOO_LARGE','입력 데이터가 너무 커요.');
    chunks.push(chunk);
  }
  if(raw)return Buffer.concat(chunks);
  try {
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(body&&typeof body==='object'&&!Array.isArray(body))return body;
  } catch {}
  throw new HttpError(400,'INVALID_JSON','JSON 객체를 보내 주세요.');
}
function sessionCookie(value,maxAge){return 'phase02='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge;}
function sessionToken(req){return /(?:^|;\s*)phase02=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie??'')?.[1];}

route('GET',/^\/health$/,async ({tx,mode})=>({status:'ok',database:(await tx.query('SELECT 1 AS ok')).rows[0].ok,mode:['production','staging'].includes(mode)?mode:'local'}),false);
route('GET',/^\/dev\/identities$/, async()=>identities,false);
route('GET',/^\/dev\/admin-identities$/, async()=>adminIdentities.map(({id,nickname,role,adminRole})=>({id,nickname,role,adminRole})),false);
route('POST',/^\/dev\/session$/,async({tx,b,req,res})=>{
  const identity=[...identities,...adminIdentities].find(account=>account.id===b.id);
  requireThat(identity,'개발 계정을 찾을 수 없어요.',404,'NOT_FOUND');
  const previous=sessionToken(req);
  if(previous)await tx.query('DELETE FROM dev_sessions WHERE token_hash=$1',[hash(previous)]);
  await tx.query('DELETE FROM dev_sessions WHERE expires_at<=now()');
  const token=randomBytes(32).toString('hex');
  await tx.query("INSERT INTO dev_sessions VALUES($1,$2,now()+interval '8 hours')",[hash(token),identity.id]);
  res.setHeader('set-cookie',sessionCookie(token,28800));
  return identity;
},false);
route('POST',/^\/dev\/logout$/,async({tx,req,res})=>{
  const token=sessionToken(req);
  if(token)await tx.query('DELETE FROM dev_sessions WHERE token_hash=$1',[hash(token)]);
  res.setHeader('set-cookie',sessionCookie('',0));
  return {ok:true};
},false);
route('GET',/^\/me$/,async({actor})=>actor);
route('GET',/^\/meta$/,async({tx,actor})=>({stickers:STICKERS.map(({id,name})=>({id,name})),
  organizations:(await tx.query('SELECT * FROM organizations WHERE $1 OR id=$2 ORDER BY id',[actor.role==='admin',actor.organization_id??null])).rows}));
route('GET',/^\/campaigns$/,({tx,query,now})=>publicCampaigns(tx,query,now),false);
route('GET',/^\/campaigns\/([^/]+)$/,({tx,m,actor})=>publicDetail(tx,m[1],actor),false);
route('POST',/^\/campaigns\/([^/]+)\/applications$/,({tx,m,actor,b,now})=>apply(tx,actor,m[1],b,now));
route('GET',/^\/me\/activity$/,({tx,actor,now})=>activity(tx,actor,now));
route('POST',/^\/me\/applications\/([^/]+)\/cancel$/,({tx,actor,m})=>cancelApplication(tx,actor,m[1]));
route('POST',/^\/me\/applications\/([^/]+)\/experience$/,({tx,actor,m,b})=>updateExperience(tx,actor,m[1],b));
route('POST',/^\/me\/applications\/([^/]+)\/review$/,({tx,actor,m,b,now})=>submitReview(tx,actor,m[1],b,now));
route('GET',/^\/me\/notifications$/,async({tx,actor,now})=>{
  await reminders(tx,actor,now);
  return (await tx.query('SELECT * FROM notifications WHERE account_id=$1 ORDER BY created_at DESC,id LIMIT 100',[actor.id])).rows;
});
route('POST',/^\/me\/notifications\/([^/]+)\/read$/,({tx,actor,m})=>
  one(tx,'UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE id=$1 AND account_id=$2 RETURNING *',[uuid(m[1]),actor.id]));
route('GET',/^\/manage\/campaigns$/,({tx,actor})=>manageList(tx,actor));
route('POST',/^\/manage\/campaigns$/,({tx,actor,b})=>writeCampaign(tx,actor,b));
route('GET',/^\/manage\/campaigns\/([^/]+)$/,({tx,actor,m,query})=>manageDetail(tx,actor,m[1],query));
route('PATCH',/^\/manage\/campaigns\/([^/]+)$/,({tx,actor,m,b})=>writeCampaign(tx,actor,b,m[1]));
route('POST',/^\/manage\/campaigns\/([^/]+)\/state$/,({tx,actor,m,b,now})=>moveCampaign(tx,actor,m[1],b,now));
route('POST',/^\/manage\/campaigns\/([^/]+)\/selection$/,({tx,actor,m,b})=>decideApplications(tx,actor,m[1],b));
route('POST',/^\/manage\/applications\/([^/]+)\/note$/,({tx,actor,m,b})=>applicationNote(tx,actor,m[1],b));
route('POST',/^\/manage\/applications\/([^/]+)\/experience$/,({tx,actor,m,b})=>updateExperience(tx,actor,m[1],b));
route('GET',/^\/manage\/campaigns\/([^/]+)\/report$/,({tx,actor,m})=>report(tx,actor,m[1]));
route('POST',/^\/admin\/reviews\/([^/]+)\/decision$/,({tx,actor,m,b})=>moderate(tx,actor,m[1],b));
route('POST',/^\/admin\/stamps\/adjust$/,({tx,actor,b})=>adjustStamps(tx,actor,b));
route('GET',/^\/admin\/overview$/,({tx,actor,now})=>overview(tx,actor,now));

route('GET',/^\/tracking$/,state,false);
route('POST',/^\/tracking$/,consent,false);
route('POST',/^\/tracking\/events$/,receive,false);
complianceRoutes(route);
commerceRoutes(route);
registerBusinessRoutes(route);
registerBusinessAnalyticsRoutes(route);
registerReviewerAnalyticsRoutes(route);
registerReportRoutes(route);
registerReviewerRoutes(route);
registerAdminConsoleRoutes(route);

export function createAppServer(db,{mode,runtime,clock=()=>new Date(),root=process.cwd(),reportError=()=>{}}={}) {
  const hosted=runtime?.hosted && runtime.mode===mode && db.native && ['staging','production'].includes(mode);
  const support=hosted?supportEmail(process.env):'';
  const visitPreview=hosted && mode==='staging' && !runtime.privateBeta && runtime.origin==='https://stampy-staging.onrender.com';
  const lab=mode==='test'&&!hosted?runtime?.journey:null;
  const auth=runtime?.auth;
  const siteDir=lab?lab.dir+'/web':'dist';
  const site=hosted||!!auth;
  const readPublic=publicReader(()=>db.transaction(tx=>inventory(tx,campaignTime(lab,clock().toISOString()))));
  const protect=site && perimeter(runtime);
  if(!hosted && (['production','staging'].includes(process.env.APP_ENV)||!['development','test'].includes(mode)||process.env.NODE_ENV==='production'||process.env.STAMPY_ENV==='production'))throw new Error('Phase 02 server is restricted to development/test.');
  const server=createServer(async(req,res)=>{
    const requestId=randomUUID(),rollback=[];
    let subject=null,sensitive=null,path='';
    const send=(status,body)=>{
      res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
      res.end(JSON.stringify(body));
    };
    try {
      // A connection accepted before close() can still deliver a final request
      // after the listener has unbound. Validate against the accepted socket.
      const localPort=req.socket.localPort;
      if(!hosted&&!localPort)return res.destroy();
      res.setHeader('X-Request-Id',requestId);
      const origin=hosted?runtime.origin:'http://127.0.0.1:'+localPort;
      if(!hosted)requireThat(req.headers.host==='127.0.0.1:'+localPort,'허용되지 않은 개발 서버 주소예요.',403,'FORBIDDEN');
      res.setHeader('X-Robots-Tag','noindex, nofollow');
      const url=new URL(req.url,origin);
      path=url.pathname.replace(/^\/api\/v1(?=\/)/,'');
      if(site){
        protect(req,res,url);
        // Cookies share a host across ports. Isolate optional measurement as well as auth.
        if(lab)req.metricsCookie='stampy_'+lab.namespace+'metrics';
        if(auth)res.setHeader('Referrer-Policy','no-referrer');
      }
      if(hosted&&auth&&(url.pathname==='/mail-check'||url.pathname==='/api/v1/mail-check')&&
         probeSite(runtime,process.env)){
        if(url.search)return send(400,{});
        if(url.pathname==='/mail-check'&&req.method==='GET')return probePage(res);
        if(url.pathname!=='/api/v1/mail-check'||req.method!=='POST')return send(405,{});
        if(req.headers.origin!==origin)return send(403,{});
        const confirmed=await confirmReceipt(db,(await readBody(req,512)).token);
        return send(confirmed?200:410,{data:{confirmed}});
      }
      if(!url.pathname.startsWith('/api/')){
        requireThat(req.method==='GET','허용되지 않은 요청이에요.',405,'METHOD_NOT_ALLOWED');
        if(!site&&url.pathname==='/'){res.writeHead(302,{location:'/STAMPY/'});return res.end();}
        if(site||url.pathname.startsWith('/STAMPY/')){
          const relative=decodeURIComponent(site?url.pathname:url.pathname.slice('/STAMPY'.length));
          if((runtime||mode==='test')&&relative==='/assets/map-config.js'){
            res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});
            return res.end('window.STAMPY_MAP_CONFIG='+JSON.stringify({naverKeyId:runtime?.mapKey||''})+';');
          }
          if(visitPreview && relative==='/assets/staging-visits.json'){
            const {visitExamples}=await import('./staging-visits.mjs');
            return send(200,visitExamples);
          }
          const pagePath=url.pathname.replace(/\/+$/,'')||'/';
          const isPublic=site&&searchable(pagePath);
          if(site&&['/robots.txt','/sitemap.xml'].includes(relative)){
            const xml=relative==='/sitemap.xml',enabled=!runtime.privateBeta&&canIndex(runtime);
            const body=xml?sitemap(enabled?await readPublic():[],origin,enabled):robots(origin,enabled);
            res.writeHead(200,{'content-type':(xml?'application/xml':'text/plain')+'; charset=utf-8','cache-control':'no-store'});
            return res.end(body);
          }
          if((isPublic||shellPaths.test(relative))&&!(site&&/^\/(styleguide|campaign-ops)\/?$/.test(relative))){
            let html=(await readFile(resolve(root,site?siteDir+'/index.html':'.stampy-local/web/index.html'),'utf8')).replace('<head>','<head>\n<meta name="stampy-phase02" content="local"><link rel="stylesheet" href="/STAMPY/assets/app/phase02.css"><link rel="stylesheet" href="/STAMPY/assets/app/business.css"><link rel="stylesheet" href="/STAMPY/assets/app/reviewer.css"><link rel="stylesheet" href="/STAMPY/assets/app/admin.css"><link rel="stylesheet" href="/STAMPY/assets/app/analytics.css">');
            if(lab?.members)html=html.replace('<head>','<head><meta name="stampy-members" content="local">');
            else if(lab){
              const card=lab.mockCard===true&&runtime.gateway?.mode==='MOCK'?' data-mock-card="true"':'';
              html=html.replace('<head>',`<head><meta name="stampy-journey" content="${campaignTime(lab,clock().toISOString())}"${card}>`);
            }
            if(lab?.social)html=html.replace('<head>','<head><meta name="stampy-social-lab" content="yes">');
            if(support)html=html.replace('<head>',`<head><meta name="stampee-support" content="${support}">`);
            if(visitPreview)html=html.replace('<head>','<head><meta name="stampee-preview-visits" content="yes">');
            if(runtime?.freeRecruitment)html=html.replace('<head>','<head><meta name="stampy-free-recruitment" content="yes">');
            if(runtime?.privateBeta){
              res.setHeader('X-Robots-Tag','noindex, nofollow');
              html=html.replace('<head>','<head><meta name="stampy-private-beta" content="yes">');
            }
            if(isPublic&&!runtime?.privateBeta){
              const page=(await readPublic()).get(pagePath);
              requireThat(page,'페이지를 찾을 수 없어요.',404,'NOT_FOUND');
              const p=presentation(page,origin,canIndex(runtime)&&!url.search&&pagePath===url.pathname);
              res.setHeader('X-Robots-Tag',p.robots);
              html=renderPublic(html,p);
            }
            res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
            return res.end(site?html.replace('<head>',auth?'<head><meta name="stampy-auth" content="enabled">'+(hosted?'<meta name="stampy-managed" content="yes">':''):'<head>').replaceAll('/STAMPY/assets/','/assets/'):html);
          }
          if(/^\/(assets|vendor)\/[\w./-]+$/.test(relative)&&!relative.split('/').includes('..')){
            const file=relative==='/assets/app/phase02.css' ? resolve(root,'app/phase02/operations.css') :
              relative==='/assets/app/reviewer.css' ? resolve(root,'app/reviewer/reviewer.css') :
              relative==='/assets/app/business.css' ? resolve(root,'app/business/business.css') :
              relative==='/assets/app/admin.css' ? resolve(root,'app/admin/admin.css') :
              relative==='/assets/app/analytics.css' ? resolve(root,'app/analytics/analytics.css') :
              resolve(root,relative.startsWith('/assets/app/')?(site?siteDir:'.stampy-local/web')+relative:'.'+relative);
            const type=staticFiles.get(file.split('.').pop());
            if(type&&file.startsWith(resolve(root)+sep)){
              const data=await readFile(file).catch(()=>null);
              if(data){res.writeHead(200,{'content-type':type});return res.end(data);}
            }
          }
        }
        return send(404,{error:{code:'NOT_FOUND',message:'페이지를 찾을 수 없어요.'},requestId});
      }
      requireThat(methods.has(req.method),'허용되지 않은 요청이에요.',405,'METHOD_NOT_ALLOWED');
      if(auth&&hosted&&authorized(runtime,'email')&&req.method==='POST'&&url.pathname==='/api/v1/mail/resend'){
        return send(200,{data:await receiveMail(db,process.env.RESEND_WEBHOOK_SECRET,await readBody(req,65536,true),req.headers)});
      }
      if(auth&&req.method==='POST'&&url.pathname==='/api/v1/payments/webhook'){
        return send(200,{data:await webhook(db,runtime.gateway,await readBody(req,65536,true),req.headers,clock().toISOString())});
      }
      if(req.method!=='GET') requireThat(req.headers.origin===origin,'같은 사이트에서 요청해 주세요.',403,'ORIGIN');

      if(auth&&/\/(verification|evidence|privacy|retention|shipping)(\/|$)/.test(path))
        sensitive=path.match(/\/(verification|evidence|privacy|retention|shipping)(\/|$)/)[1];
      if(auth&&subject===null&&!sensitive){
        const scope=path.match(/^\/(?:reviewer|me|business)(?:\/commerce)?\/(applications|orders|report-files)\//);
        if(scope)sensitive=scope[1];
      }
      if(site){
        requireThat(!path.startsWith('/dev/'),'페이지를 찾을 수 없어요.',404,'NOT_FOUND');
        if(!auth)requireThat(req.method==='GET' && /^\/(health|content|policies|campaigns(?:\/[^/]+)?)$/.test(path),'인증 서비스 준비 중이에요.',401,'AUTH_REQUIRED');
      }
      if(auth){
        if(req.method!=='GET')requireThat(req.headers['x-stampy']==='1','요청을 확인해 주세요.',403,'CSRF');
        const callback=path.match(/^\/auth\/callback\/(kakao|naver)$/);
        if(callback&&req.method==='GET')return await auth.callback(req,res,url,callback[1]);
        if(/^\/auth\/[a-z-]{2,24}$/.test(path)){
          const data=await auth.request(req,res,path.slice(6),req.method==='GET'?{}:await readBody(req),requestId);
          return send(200,{data});
        }
      }
      const item=routes.find(r=>r.method===req.method&&r.pattern.test(path));
      requireThat(item,'API를 찾을 수 없어요.',404,'NOT_FOUND');
      const upload=auth&&(path==='/business/verification/files'||req.method==='POST'&&path==='/business/campaigns'||
        req.method==='PATCH'&&/^\/business\/campaigns\/[a-f0-9-]{36}$/.test(path));
      const body=req.method==='GET'?{}:await readBody(req,upload?3*1024*1024:64*1024);
      if(upload&&path!=='/business/verification/files'){
        const {cover,...fields}=body;
        requireThat(Buffer.byteLength(JSON.stringify(fields))<=65536,'사진 외 입력 내용을 줄여 주세요.',413,'SIZE');
      }
      if(auth&&['/privacy/export','/privacy/requests'].includes(path))await auth.limitPrivacy(db,req);
      const real=clock().toISOString(),campaignNow=campaignTime(lab,real);
      const now=campaignRoute.test(path)?campaignNow:real;
      const intent=auth&&req.method==='POST'&&path==='/business/verification/files'?await reserve(db,'evidence'):null;
      const data=await db.transaction(async tx=>{
        tx.intent=intent;
        Object.assign(tx,{requestId,mode,runtime,onRollback:rollback,gateway:runtime?.gateway});
        const token=site?null:sessionToken(req);
        tx.identify=id=>{subject=id};
        const actor=auth?await auth.actor(tx,req,path,item.auth):token?(await tx.query(`SELECT u.id,u.nickname,r.role,m.organization_id FROM dev_sessions s
          JOIN accounts u ON u.id=s.account_id JOIN account_roles r ON r.account_id=u.id
          LEFT JOIN memberships m ON m.account_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now()`,[hash(token)])).rows[0]:null;
        subject=actor?.id??null;
        if(runtime?.privateBeta&&!actor&&path.startsWith('/campaigns')){
          if(path==='/campaigns'&&req.method==='GET')return [];
          throw new HttpError(404,'NOT_FOUND','초대 회원으로 로그인해 주세요.');
        }
        if(/^(?:\/admin\/console|\/business)\/commerce\//.test(path))requireThat(auth,'회원 인증 환경이 필요합니다.',403);
        if(path.startsWith('/tracking'))requireThat(auth,'인증 환경에서만 사용할 수 있어요.',403);
        if(item.auth)requireThat(actor,'개발 계정을 선택해 주세요.',401,'AUTH_REQUIRED');
        if(actor?.role==='admin')Object.assign(actor,await loadAdminAccess(tx,actor.id));
        if(actor?.role==='admin'&&guardedPath.test(path)){
          const permission=item.permission??legacyPermission(req.method,path);
          requireThat(permission,'이 작업을 할 권한이 없어요.',403,'PERMISSION_DENIED');
          requirePermission(actor,permission);
        }
        // Loading the console session or changing a stop switch must not itself
        // publish a due reservation. Workers and campaign routes advance the clock.
        const controlPath=/^\/admin\/console\/(session|operations|settings)(\/|$)/.test(path);
        if(!controlPath&&(!hosted||auth)&&/^\/(campaigns|manage|admin|business|reviewer|me\/)/.test(path))await refreshStates(tx,campaignNow);
        if(auth&&req.method==='PATCH'&&['/reviewer/profile','/business/settings'].includes(path))
          await access(tx,actor.id,actor.organization_id??actor.id,path==='/reviewer/profile'?'account.profile':'account.organization');
        return item.fn({tx,actor,mode,m:path.match(item.pattern),b:body,req,res,query:url.searchParams,now});
      });
      rollback.length=0;
      const result=data instanceof AfterCommit?await data.run(db):data;
      if(result instanceof FileResult){
        res.writeHead(200,{'content-type':result.type,'content-length':result.body.length,'cache-control':'no-store','x-content-type-options':'nosniff',
          'content-disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(result.filename)});
        return res.end(result.body);
      }
      send(200,{data:result});
    } catch (error) {
      for(const undo of rollback)await undo().catch(()=>reportError(Error('Cleanup required'),requestId));
      if(sensitive)await db.transaction(tx=>access(Object.assign(tx,{requestId}),subject,sensitive,sensitive+'.request','denied')).catch(()=>reportError(Error('Audit failed'),requestId));
      if(auth)res.removeHeader('Set-Cookie');
      if(error instanceof URIError)return send(400,{error:{code:'BAD_PATH',message:'요청 주소를 확인해 주세요.'},requestId});
      const known=error instanceof HttpError;
      if(!known)reportError(error,requestId);
      const offline=!known&&transientDatabaseError(error);
      const status=known?error.status:offline?503:500;
      if(auth&&!offline)await recordFailure(db,mode,failureSeries(req.method,path,status,known?error.code:null));
      send(status,{error:{code:known?error.code:offline?'UNAVAILABLE':'INTERNAL',
        message:known?error.message:offline?'일시적으로 연결할 수 없어요. 잠시 후 다시 확인하세요.':'처리 중 오류가 발생했어요.',
        fields:known?error.fields:{}},requestId});
    }
  });
  return server;
}
