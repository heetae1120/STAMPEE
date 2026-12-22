import {operationHealth} from './operation-health.mjs';
import {launchStatus,emergencyStop,betaGrant,mailAttentionWhere} from './launch.mjs';
import {authorized} from './activation.mjs';
import {readDecisions,recordDecision} from './decisions.mjs';
import {can,requirePermission} from './admin-permissions.mjs';
import {finance} from './commerce/finance.mjs';
import {secure,rows} from './compliance/common.mjs';
import {canIndex,inventory} from './search.mjs';
import {configured} from './marketing-providers.mjs';
import {paused} from './measurement.mjs';
import {resolvePeriod} from './analytics/period.mjs';

const percent=(n,d)=>d?Math.round(1000*n/d)/10:null;
async function marketing({tx,actor,query,now}){
 secure(tx);requirePermission(actor,'analytics.read');
 const period=resolvePeriod(query,now);
 const events=await rows(tx,`SELECT e.session_id,e.name,e.mode,e.attribution FROM measurement_events e
 JOIN measurement_sessions s ON s.id=e.session_id WHERE s.expires_at>now() AND ($1::timestamptz IS NULL OR e.occurred_at>=$1)
 AND e.occurred_at<$2 AND e.mode=ANY($3)`,[period.start,period.end,tx.mode==='test'?['LOCAL',tx.gateway?.mode??'OFF']:authorized(tx.runtime,'tracking')?['PRODUCTION']:[]]);
 const visits=new Set(),sessions=new Map(),counts={},channels={};
 for(const e of events){
   const first=query.get('model')==='first';
   const touch=e.attribution[first?'first':'last'];
   const channel=touch?.utm_source||touch?.referrer||'direct';
   const group=channels[channel]??={visits:0,registrations:0,purchases:0};
   const person=sessions.get(e.session_id)??{};
   sessions.set(e.session_id,person);
   if(e.name==='page_view'&&!visits.has(e.session_id)){group.visits++;visits.add(e.session_id)}
   if(['sign_up_complete','business_signup_complete'].includes(e.name))group.registrations++;
   if(e.name==='purchase')group.purchases++;
   counts[e.name]=(counts[e.name]??0)+1;
   person[e.name]=(person[e.name]??0)+1;
 }
 const users=[...sessions.values()];
 const n=fn=>users.filter(fn).length;
 const signed=n(u=>u.sign_up_complete),experienced=n(u=>u.experience_complete);
 const summary={visits:visits.size,signupRate:percent(n(u=>u.page_view&&u.sign_up_complete),visits.size),
   applyRate:percent(n(u=>u.sign_up_complete&&u.application_complete),signed),firstExperience:experienced,
   repeatRate:percent(n(u=>u.experience_complete>1),experienced)};
 const response={period,counts,channels,summary,measured:!!events.length,external:false,mode:tx.mode};
 if(can(actor,'finance.read')){
   const {mode,summary,brands,settlements}=await finance({tx,actor,query,now});
   response.sales={mode,summary,brands,contribution:settlements?.length&&settlements.every(x=>!x.estimated&&x.contribution!=null)?
    settlements.reduce((sum,x)=>sum+x.contribution,0):null};
 }
 return response;
}
async function operations({tx,actor,now}){
 secure(tx);requirePermission(actor,'settings.read');
 const pages=[...(await inventory(tx,now)).values()];
 const runtime=tx.runtime;
 const [db]=await rows(tx,`SELECT (SELECT max(name) FROM schema_migrations) AS migration,
 (SELECT count(*) FROM worker_alerts) AS alerts,(SELECT count(*) FROM sale_alerts WHERE resolved_at IS NULL) AS reconciliation,
 (SELECT count(*) FROM external_intents WHERE created_at<now()-interval '1 hour') AS recovery,
 (SELECT count(*) FROM email_outbox) AS email,
 (SELECT count(*) FROM delivery_attempts WHERE template<>'payment' AND state='accepted') AS auth_accepted,
 (SELECT count(*) FROM auth_mail_results WHERE outcome='delivered') AS auth_delivered,
 (SELECT count(DISTINCT delivery_id) FROM auth_mail_results WHERE outcome IN ('bounced','failed','complained')) AS auth_rejected,
 (SELECT count(*) FROM delivery_attempts WHERE state IN ('failed','unknown') OR state='sending' AND updated_at<now()-interval '5 minutes') AS mail_attention,
 (SELECT count(*) FROM (SELECT account_id FROM stamp_ledger GROUP BY account_id HAVING sum(amount)<0) l) AS negative,
 (SELECT count(*) FROM reward_items r WHERE stock<>coalesce((SELECT sum(delta) FROM reward_stock_movements WHERE item_id=r.id),0)) AS stock,
 (SELECT count(*) FROM measurement_events) AS events`);
 const mail=await rows(tx,'SELECT state,count(*)::int AS count FROM transaction_mail WHERE environment=$1 GROUP BY state ORDER BY state',[runtime.mode]);
 const mailAttention=await rows(tx,`SELECT CASE WHEN template ~ '^(reward_|stamps_|sticker_)' THEN '보상'
   WHEN template ~ '^review_' THEN '리뷰' ELSE '서비스' END AS kind,state,attempts,changed_at
   FROM transaction_mail WHERE environment=$1 AND ${mailAttentionWhere}
   ORDER BY changed_at DESC LIMIT 20`,[runtime.mode]);
 const jobs=await rows(tx,'SELECT kind,status,count(*)::int AS count FROM background_jobs GROUP BY kind,status ORDER BY kind,status');
 const recent=await rows(tx,"SELECT kind,attempts FROM background_jobs WHERE last_error IS NOT NULL ORDER BY run_at DESC LIMIT 8");
 const indexing=canIndex(runtime);
 const launch=await launchStatus(tx,actor);
 const health=launch.canStop?await operationHealth(tx,launch,now):undefined;
 return {db:{...db,worker:launch.seenAt},launch,health,mail,mailAttention,jobs,recent,origin:runtime.origin,mode:runtime.mode,indexing,publicPages:pages.length,
   sitemap:indexing?pages.filter(p=>p.index&&p.path===p.canonical).length:0,
   auth:runtime.selected.AUTH,payment:tx.gateway?.mode??'OFF',tracking:runtime.mode==='test'&&!await paused(tx,'tracking'),
   configured:configured(),external:false};
}
export function releaseRoutes(admin){
 admin('POST',/^\/admin\/console\/operations\/stop$/,'settings.manage',emergencyStop);
 admin('POST',/^\/admin\/console\/operations\/beta$/,'settings.manage',betaGrant);
 admin('GET',/^\/admin\/console\/settings\/decisions$/,'settings.read',readDecisions);
 admin('POST',/^\/admin\/console\/settings\/decisions$/,'settings.manage',recordDecision);
 admin('GET',/^\/admin\/console\/marketing$/,'analytics.read',marketing);
 admin('GET',/^\/admin\/console\/operations$/,'settings.read',operations);
}
