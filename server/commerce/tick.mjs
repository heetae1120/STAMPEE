import {trading} from './gateway.mjs';
import {expire} from './orders.mjs';
import {processHint,reconcile} from './payments.mjs';
import {refreshStates} from '../campaigns.mjs';
export async function commerceTick(db,gateway,mode,now=new Date().toISOString(),campaignNow=now){
 if(!trading(mode,gateway))return;
 await db.transaction(async tx=>{
   Object.assign(tx,{mode,gateway});
   await refreshStates(tx,campaignNow);
   await expire(tx,now);
 });
 for(const {digest} of (await db.query("SELECT digest FROM pg_inbox WHERE state='waiting' AND retry_at<=now() AND order_id IN (SELECT id FROM sale_orders WHERE mode=$1) ORDER BY retry_at LIMIT 20",[gateway.mode])).rows)
   await processHint(db,gateway,digest,now);
 for(const {id} of (await db.query(`SELECT o.id FROM sale_orders o JOIN sale_payments p ON o.id=p.order_id
    WHERE o.mode=$1 AND (p.retry_at IS NULL OR p.retry_at<=$2) AND
    ((o.state='processing' AND p.started_at<$2::timestamptz-interval '30 seconds') OR EXISTS(
     SELECT 1 FROM sale_refunds f WHERE f.order_id=o.id AND f.state IN ('processing','unknown') AND f.started_at<$2::timestamptz-interval '30 seconds'))
    ORDER BY p.retry_at NULLS FIRST LIMIT 20`,[gateway.mode,now])).rows){
   await db.query("UPDATE sale_payments SET retry_at=$2::timestamptz+interval '5 minutes' WHERE order_id=$1",[id,now]);
   await reconcile(db,gateway,id,now);
 }
}
