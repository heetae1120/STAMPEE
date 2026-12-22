import {notify} from './records.mjs';
import {runReviewerReminders} from './reviewer.mjs';
import {runAutomation} from './automation.mjs';
import {renderSnapshot} from './reports/lease.mjs';
import {loadAdminAccess} from './admin-permissions.mjs';
import {publishEntry} from './admin-content.mjs';
import {enqueue} from './queue.mjs';

export async function schedule(db,now=Date.now()){
  await db.transaction(async tx=>{
    await tx.exec("INSERT INTO worker_pulse VALUES ('main',now()) ON CONFLICT(worker) DO UPDATE SET seen_at=now()");
    if(process.env.APP_ENV==='test')await tx.exec('DELETE FROM measurement_sessions WHERE expires_at<=now()');
    for(const [kind,period] of [['reminders',60000],['automation',600000]]){
      await enqueue(tx,kind,Math.floor(now/period));
    }
  });
}

export function handlers(adapters,campaignClock=()=>new Date().toISOString()){
  return {
    reminders:tx=>runReviewerReminders({transaction:fn=>fn(tx)},campaignClock()),
    async automation(tx){
      await runAutomation(tx,{now:campaignClock()});
      // Recompute the current internal watch list. Never decide on behalf of an operator.
      await tx.exec(`DELETE FROM worker_alerts;
        INSERT INTO worker_alerts(kind,target)
          SELECT 'campaign_pending',id::text FROM campaigns WHERE state='pending'
          UNION ALL SELECT 'low_stock',id FROM reward_items WHERE active AND stock<=
            (SELECT value::int FROM platform_settings WHERE key='reward.low_stock_threshold')
          UNION ALL SELECT 'shipping_overdue',a.id::text FROM operations o
            JOIN applications a ON o.application_id=a.id JOIN campaigns c ON c.id=a.campaign_id
            WHERE c.kind='delivery' AND o.state IN ('pending','preparing') AND c.experience_end<now()
          UNION ALL SELECT 'verification',organization_id FROM verification_cases WHERE state IN ('submitted','under_review')
          UNION ALL SELECT 'review_wait',r.id::text FROM reviews r JOIN review_submissions s ON r.id=s.review_id AND r.revision=s.revision
            WHERE r.status='submitted' AND s.submitted_at<now()-interval '1 day'
          UNION ALL SELECT 'payment_'||kind,order_id::text FROM sale_alerts WHERE resolved_at IS NULL
          UNION ALL SELECT 'worker_failed',id::text FROM background_jobs WHERE status='failed'
          UNION ALL SELECT 'support_wait',id::text FROM reviewer_cases WHERE state IN ('received','checking') AND created_at<now()-interval '1 day'
          UNION ALL SELECT 'dispute_wait',id::text FROM disputes WHERE state IN ('open','investigating') AND created_at<now()-interval '1 day'`);
      const ops=await tx.query(`SELECT a.account_id,w.kind,w.target FROM admin_role_assignments a
        JOIN members m USING(account_id) CROSS JOIN worker_alerts w WHERE role_id='SUPER_ADMIN' AND m.status='ACTIVE'`);
      for(const {account_id,kind,target} of ops.rows)
        await notify(tx,account_id,'operations',target,'운영 점검이 필요한 업무가 있어요.','ops:'+account_id+':'+kind+':'+target);
    },
    async cms(tx,{actorId,id,version,action,key}){
      if(key&&!(await tx.query('SELECT 1 FROM cms_entries WHERE id=$1 AND schedule_id=$2 FOR UPDATE',[id,key])).rows.length)return;
      if((await tx.query("SELECT 1 FROM members WHERE account_id=$1 AND status<>'ACTIVE'",[actorId])).rows.length)throw Error('Inactive publisher');
      if(!['publish','unpublish'].includes(action))throw Error('Invalid action');
      const actor={id:actorId,role:'admin',...await loadAdminAccess(tx,actorId)};
      await publishEntry(tx,actor,id,action,{version,reason:'예약 콘텐츠'});
    },
    splitPdf:true,pdf:renderSnapshot,
    email:(tx,p,id)=>adapters.email.send(tx,p,id),
    reconcile:(_tx,p)=>adapters.payment.reconcilePayment(p)
  };
}
