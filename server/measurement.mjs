import {authorized} from './activation.mjs';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {attribution} from '../app/data/attribution.ts';
import {requireThat,choice,yes,uuid} from './validation.mjs';

const one=async(tx,sql,args=[])=>(await tx.query(sql,args)).rows[0];
const digest=value=>createHash('sha256').update(value).digest('hex');
const metricsCookie=req=>req.metricsCookie??'stampy_metrics';
const token=req=>{
 const prefix=metricsCookie(req)+'=';
 const value=req.headers.cookie?.split(/;\s*/).find(v=>v.startsWith(prefix))?.slice(prefix.length);
 return digest(/^[a-f0-9]{64}$/.test(value)?value:'');
};
const policy=async tx=>(process.env.APP_ENV==='production'?'production-v1/':'local-v1/')+(await one(tx,`SELECT version FROM policy_versions WHERE policy='marketing' AND status='published'
 AND (effective_on<=(now() AT TIME ZONE 'Asia/Seoul')::date OR created_by IS NULL) ORDER BY published_at DESC LIMIT 1`))?.version;
export async function paused(tx,key){
 return (await one(tx,"SELECT value FROM platform_settings WHERE key=$1",['pause.'+key]))?.value===true;
}
export async function guard(tx,key){
 requireThat(!await paused(tx,key),'점검 중이에요. 기존 내역은 계속 확인할 수 있어요.',503,'PAUSED');
}
const member=tx=>tx.member?.account_id??null;
const live=()=>authorized({hosted:true,mode:'production'},'tracking')&&process.env.APP_ENV==='production'&&!!process.env.MEASUREMENT_POLICY;
const allowed=async tx=>(tx.mode==='test'||tx.mode==='production'&&live()&&await policy(tx)===process.env.MEASUREMENT_POLICY)&&tx.native&&tx.member?.role!=='admin'&&!await paused(tx,'tracking');
async function session(tx,req){
 return one(tx,`SELECT * FROM measurement_sessions WHERE digest=$1 AND expires_at>now()
   AND member_id IS NOT DISTINCT FROM $2::text AND policy=$3 FOR UPDATE`,[token(req),member(tx),await policy(tx)]);
}
async function history(tx,id,analytics,ads,version){
 if(id)await tx.query(`INSERT INTO consent_events(account_id,policy,version,effective_on,accepted)
 SELECT $1,p,$2,current_date,a FROM (VALUES ('analytics',$3::boolean),('ads',$4::boolean)) v(p,a)`,[id,version,analytics,ads]);
}
export async function stopTracking(tx,id){
 const old=await one(tx,'DELETE FROM measurement_sessions WHERE member_id=$1 RETURNING policy',[id]);
 if(old)await history(tx,id,false,false,old.policy);
}
export async function bindTracking(tx,req,id){
 if(!tx.native||await paused(tx,'tracking'))return;
 const visit=await one(tx,`UPDATE measurement_sessions SET member_id=$1 WHERE digest=$2 AND member_id IS NULL
 AND expires_at>now() AND policy=$3 AND NOT EXISTS(SELECT FROM measurement_sessions WHERE member_id=$1) RETURNING *`,[id,token(req),await policy(tx)]);
 if(visit)await history(tx,id,visit.analytics,visit.ads,visit.policy);
}
export async function state({tx,req}){
 const enabled=await allowed(tx),s=enabled?await session(tx,req):null;
 const tags=enabled&&tx.mode==='production'&&s?.analytics?{
  ga:process.env.GA4_MEASUREMENT_ID,gtm:process.env.GTM_CONTAINER_ID,pixel:s.ads?process.env.META_PIXEL_ID:undefined
 }:undefined;
 return {enabled,tags,analytics:!!s?.analytics,ads:!!s?.ads,version:await policy(tx),maintenance:await paused(tx,'maintenance')};
}
export async function consent({tx,req,res,b,now}){
 const analytics=yes(b.analytics,'analytics'),ads=yes(b.ads,'ads'),id=member(tx);
 const version=await policy(tx);
 if(analytics||ads)requireThat(await allowed(tx)&&version===b.version,'현재 선택 분석이 비활성 상태예요.',403,'DISABLED');
 await tx.query('DELETE FROM measurement_sessions WHERE digest=$1 OR member_id=$2',[token(req),id]);
 await history(tx,id,analytics,ads,version);
 const key=analytics||ads?randomBytes(32).toString('hex'):'';
 if(key)await tx.query(`INSERT INTO measurement_sessions(digest,member_id,analytics,ads,policy,first_touch,last_touch,granted_at)
    VALUES($1,$2,$3,$4,$5,$6,$6,$7)`,[digest(key),id,analytics,ads,version,analytics?attribution(b.touch):{},now]);
 res.setHeader('Set-Cookie',metricsCookie(req)+'='+key+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(key?'86400':'0')+(tx.mode==='test'?'':'; Secure'));
 return {analytics,ads,version,enabled:await allowed(tx)};
}

async function write(tx,s,name,actor,source,{campaign,product,order,amount,mode=live()?'PRODUCTION':'LOCAL',key=randomUUID(),when}={}){
 const row=await one(tx,`INSERT INTO measurement_events(session_id,name,actor_type,origin,attribution,consent,campaign_id,product,order_id,amount,mode,dedupe,occurred_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,coalesce($13::timestamptz,now())) ON CONFLICT DO NOTHING RETURNING id`,
 [s.id,name,actor,source,{first:s.first_touch,last:s.last_touch},{analytics:true,ads:s.ads,policy:s.policy},
 campaign??null,product??null,order??null,amount??null,mode,key,when??null]);
 if(row&&name==='purchase'&&mode==='PRODUCTION'&&source==='server'&&s.ads&&live())
   await tx.query('INSERT INTO conversion_delivery(event_id) VALUES($1) ON CONFLICT DO NOTHING',[row.id]);
 return {recorded:!!row};
}
const client=['page_view','view_campaign_list','view_campaign','view_map','search_campaign','application_start',
 'sign_up_start','business_signup_start','reward_view','view_business_landing','view_service_product'];
export async function receive({tx,b,req}){
 const name=choice(b.name,'name',client),key=uuid(b.id);
 const s=await allowed(tx)&&await session(tx,req);
 if(!s?.analytics)return {recorded:false};
 const touch=attribution(b.touch);
 if(name==='page_view'&&(touch.utm_source||touch.referrer)){
   await tx.query('UPDATE measurement_sessions SET last_touch=$2 WHERE id=$1',[s.id,touch]);
   s.last_touch=touch;
 }
 const campaign=['view_campaign','application_start'].includes(name)?uuid(b.campaign):null;
 if(campaign&&!await one(tx,"SELECT 1 FROM campaigns WHERE id=$1 AND state IN ('scheduled','open','closed','selecting','experiencing','reviewing','completed')",[campaign]))return {recorded:false};
 return write(tx,s,name,tx.member?.role??'visitor','browser',{key,campaign});
}
// Optional measurement may neither commit a rolled-back conversion nor abort a sale.
export async function conversion(tx,id,name,data={}){
 if(!tx.native||!id||!name||process.env.APP_ENV!=='test'&&!live())return;
 await tx.exec('SAVEPOINT optional_conversion');
 try{
   const s=await one(tx,`SELECT s.*,m.role FROM measurement_sessions s JOIN members m ON m.account_id=s.member_id
    WHERE s.member_id=$1 AND s.analytics AND m.status='ACTIVE' AND s.expires_at>now()
    AND m.role<>'admin' AND NOT EXISTS(SELECT 1 FROM platform_settings WHERE key='pause.tracking' AND value='true') FOR SHARE OF s`,[id]);
   if(s&&s.policy===await policy(tx)&&(!data.when||+new Date(data.when)>=+new Date(s.granted_at))){
     await write(tx,s,name,s.role,'server',data);
   }
 }catch{
   await tx.exec('ROLLBACK TO SAVEPOINT optional_conversion');
   console.error('Optional conversion skipped');
 }
 await tx.exec('RELEASE SAVEPOINT optional_conversion');
}
export async function saleConversion(tx,o,kind,when,amount,ref){
 const name={approved:'purchase',promotion:'free_promotion',refunded:'refund',created:'begin_checkout',consumed:'campaign_published'}[kind];
 if(!name||!(process.env.APP_ENV==='test'?['MOCK','TEST'].includes(o.mode):live()&&o.mode==='PRODUCTION'))return;
 const data={order:o.id,campaign:o.campaign_id,amount,mode:o.mode,key:kind==='refunded'?ref:o.id,when};
 await conversion(tx,o.buyer,name,data);
 if(kind==='approved'&&await one(tx,`SELECT 1 FROM sale_orders o JOIN sale_payments p ON p.order_id=o.id
  WHERE o.organization_id=$1 AND o.id<>$2 AND o.mode=$3 AND p.approved_amount>0 LIMIT 1`,[o.organization_id,o.id,o.mode]))
   await conversion(tx,o.buyer,'repeat_purchase',data);
}
