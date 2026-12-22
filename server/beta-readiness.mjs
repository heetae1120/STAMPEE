// Use one row per transport attempt, regardless of webhook order or retries.
// These are aggregate observations, never an approval to deliver or publish.
export async function authMailHealth(tx){
  const {rows:[mail]}=await tx.query(`WITH attempts AS (
    SELECT d.id,d.template,d.state,d.updated_at,
      bool_or(r.outcome='delivered') IS TRUE AS delivered,
      bool_or(r.outcome IN ('bounced','failed','complained')) IS TRUE AS rejected,
      bool_or(r.outcome='delivery_delayed') IS TRUE AS delayed
    FROM delivery_attempts d LEFT JOIN auth_mail_results r ON r.delivery_id=d.id
    WHERE d.template<>'payment'
    GROUP BY d.id
    HAVING d.updated_at>=statement_timestamp()-interval '24 hours'
      OR max(r.received_at)>=statement_timestamp()-interval '24 hours'
  )
  SELECT
    count(*) FILTER(WHERE state='accepted')::int AS accepted,
    count(*) FILTER(WHERE state='accepted' AND delivered AND NOT rejected)::int AS delivered,
    count(*) FILTER(WHERE state IN ('unknown','failed') OR rejected
      OR (state IN ('queued','sending') AND updated_at<statement_timestamp()-interval '5 minutes')
      OR (state='accepted' AND NOT delivered AND
        (delayed OR updated_at<statement_timestamp()-interval '10 minutes')))::int AS issues,
    count(*) FILTER(WHERE state='local')::int AS local
  FROM attempts`);
  return mail;
}

export function invitationIssues(status){
  const issues=[];
  if(!status.binding||!status.ownerMfa)issues.push('DB_OR_OWNER');
  if(!['privacy','service','marketing'].every(key=>status.policies.some(p=>p.policy===key&&p.ready)))
    issues.push('POLICIES');
  if(!status.controlsValid||!['pause.signup','pause.maintenance'].every(key=>
    status.switches.some(s=>s.key===key&&s.applied===false)))issues.push('INTAKE');
  if(status.worker!=='fresh'||[status.failed,status.overdue,status.mailIssues].some(n=>n!==0))
    issues.push('WORKER_OR_MAIL');
  if(status.authMail?.issues!==0)issues.push('AUTH_MAIL');
  return issues;
}
