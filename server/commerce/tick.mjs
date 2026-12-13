import {expire} from './orders.mjs';
import {processHint,reconcile} from './payments.mjs';
import {refreshStates} from '../campaigns.mjs';
export async function commerceTick(db,gateway,mode,now=new Date().toISOString()){
 if(!['MOCK','TEST'].includes(gateway?.mode))return;
 await db.transaction(async tx=>{
   Object.assign(tx,{mode,gateway});
   await refreshStates(tx,now);
   await expire(tx,now);
 });
 for(const {digest} of (await db.query("SELECT digest FROM pg_inbox WHERE state='waiting' AND retry_at<=now() ORDER BY retry_at LIMIT 20")).rows)
   await processHint(db,gateway,digest,now);
 for(const {id} of (await db.query(`SELECT o.id FROM sale_orders o JOIN sale_payments p ON o.id=p.order_id
    WHERE o.mode=$1 AND o.state='processing' AND p.started_at<$2::timestamptz-interval '30 seconds'
    ORDER BY p.started_at LIMIT 20`,[gateway.mode,now])).rows)
   await reconcile(db,gateway,id,now);
}
