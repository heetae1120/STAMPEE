import {runReviewerReminders} from './reviewer.mjs';
import {runAutomation} from './automation.mjs';
import {one} from './records.mjs';
import {reportHtml} from './reports/template.mjs';
import {renderPdf} from './reports/pdf.mjs';
import {loadAdminAccess} from './admin-permissions.mjs';
import {publishEntry} from './admin-content.mjs';
import {enqueue} from './queue.mjs';

export async function schedule(db,now=Date.now()){
  await db.transaction(async tx=>{
    for(const [kind,period] of [['reminders',60000],['automation',600000]]){
      await enqueue(tx,kind,Math.floor(now/period));
    }
  });
}

export function handlers(adapters){
  return {
    reminders:tx=>runReviewerReminders({transaction:fn=>fn(tx)}),
    async automation(tx){
      await runAutomation(tx,{now:new Date().toISOString()});
      // Recompute the current internal watch list. Never decide on behalf of an operator.
      await tx.exec(`DELETE FROM worker_alerts;
        INSERT INTO worker_alerts(kind,target)
          SELECT 'campaign_pending',id::text FROM campaigns WHERE state='pending'
          UNION ALL SELECT 'out_of_stock',id FROM reward_items WHERE active AND stock=0
          UNION ALL SELECT 'shipping_overdue',a.id::text FROM operations o
            JOIN applications a ON o.application_id=a.id JOIN campaigns c ON c.id=a.campaign_id
            WHERE c.kind='delivery' AND o.state='preparing' AND c.experience_end<now()`);
    },
    async cms(tx,{actorId,id,version,action}){
      if(!['publish','unpublish'].includes(action))throw Error('Invalid action');
      const actor={id:actorId,role:'admin',...await loadAdminAccess(tx,actorId)};
      await publishEntry(tx,actor,id,action,{version,reason:'예약 콘텐츠'});
    },
    async pdf(tx,{id}){
      const r=await one(tx,'SELECT * FROM generated_reports WHERE id=$1 FOR UPDATE',[id]);
      if((await tx.query("SELECT 1 FROM report_renders WHERE report_id=$1 AND status='ready'",[id])).rows.length)return;
      const bytes=await renderPdf(reportHtml(r.snapshot,id),{footer:'STAMPY · '+r.snapshot.organization+' · '+id.slice(0,8)});
      await tx.query("INSERT INTO report_renders(report_id,format,status,bytes,created_by) VALUES($1,'pdf','ready',$2,$3)",[id,bytes,r.created_by]);
    },
    email:(tx,p,id)=>adapters.email.send(tx,p,id),
    reconcile:(_tx,p)=>adapters.payment.reconcilePayment(p)
  };
}
