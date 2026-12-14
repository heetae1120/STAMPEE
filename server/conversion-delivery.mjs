import {authorized} from './activation.mjs';
import {preview,configured} from './marketing-providers.mjs';

// Only completed server-side production purchases. No browser purchase pixel,
// provider token in URLs or secondary sends of repeat_purchase. Refunds remain
// first-party records pending the provider-specific adjustment contract.
export async function conversionDelivery(db,c,e,transport=fetch){
 const fixture=c.mode==='test'&&!c.hosted&&transport!==fetch;
 if(!(fixture||c.mode==='production'&&authorized(c,'tracking'))||
    !configured(e).Pixel||!configured(e).CAPI||!/^v[1-9]\d*\.\d+$/.test(e.META_GRAPH_VERSION??''))return 'disabled';
 const row=await db.transaction(async tx=>{
   await tx.query("UPDATE conversion_delivery SET state='unknown' WHERE state='sending' AND due_at<now()");
   const found=(await tx.query(`SELECT ev.*,d.attempts FROM conversion_delivery d JOIN measurement_events ev ON d.event_id=ev.id
     JOIN measurement_sessions s ON s.id=ev.session_id JOIN members m ON s.member_id=m.account_id
     JOIN sale_orders o ON o.id=ev.order_id JOIN sale_payments p ON p.order_id=o.id
     WHERE ev.origin='server' AND ev.name='purchase' AND ev.mode='PRODUCTION' AND o.mode='PRODUCTION'
       AND p.approved_amount=ev.amount AND o.buyer=m.account_id AND m.status='ACTIVE'
       AND (SELECT mode FROM runtime_environment)=$1 AND s.analytics AND s.ads AND s.expires_at>now()
       AND ev.consent->>'policy'=s.policy AND s.policy=$2
       AND NOT EXISTS(SELECT FROM platform_settings WHERE key='pause.tracking' AND value='true')
       AND d.state='queued' AND d.due_at<=now() ORDER BY d.due_at LIMIT 1 FOR UPDATE OF d SKIP LOCKED`,[c.mode,e.MEASUREMENT_POLICY])).rows[0];
   if(!found)return;
   await tx.query("UPDATE conversion_delivery SET state='sending',attempts=attempts+1,due_at=now()+interval '1 minute' WHERE event_id=$1",[found.id]);
   return found;
 });
 if(!row)return 'idle';
 const payload=preview(row,e).channels.capi;
 let state='failed';
 if(payload)try{
   const result=await transport('https://graph.facebook.com/'+e.META_GRAPH_VERSION+'/'+e.META_PIXEL_ID+'/events',{
     method:'POST',signal:AbortSignal.timeout(6000),redirect:'error',
     headers:{Authorization:'Bearer '+e.META_CAPI_ACCESS_TOKEN,'Content-Type':'application/json'},
     body:JSON.stringify({data:[payload]})});
   if(result.ok)state=(await result.json()).events_received===1?'accepted':'unknown';
   else if(result.status===429&&row.attempts<2)state='queued';
   else if(result.status>=500||result.status===408)state='unknown';
 }catch{state='unknown'}
 await db.query("UPDATE conversion_delivery SET state=$2 WHERE event_id=$1 AND state='sending'",[row.id,state]);
 return state;
}
