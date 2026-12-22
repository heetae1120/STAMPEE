import {authorized} from './activation.mjs';
import {authMailHealth} from './beta-readiness.mjs';
import {log} from './security.mjs';

// Fixed vocabulary only. No URLs, provider text, account IDs or IP addresses in the DB.
export function failureSeries(method,path,status,code){
  const scope=method==='POST'&&path==='/auth/login'?'login':
    method==='POST'&&/^\/auth\/(signup|verify|resend)$/.test(path)?'signup':
    method==='POST'&&/^\/campaigns\/[^/]+\/applications$/.test(path)?'application':
    ['POST','PATCH'].includes(method)&&/^\/(business|manage)\/campaigns(\/|$)/.test(path)?'recruitment':
    status>=500?'web':null;
  if(!scope)return null;
  const category=status===429?'limited':code==='PAUSED'?'paused':
    status===503||status===502||status===504?'unavailable':status>=500?'internal':'rejected';
  return {scope,category};
}

// Record separately from the failed transaction. Diagnostic failures must not
// change the original response or replay an operation.
export async function recordFailure(db,mode,series){
  if(!series)return;
  try{
    await db.query(`INSERT INTO operation_failures(scope,category,slot,hour_start,last_seen,attempts)
      VALUES($1,$2,extract(hour from statement_timestamp() AT TIME ZONE 'UTC'),
        date_trunc('hour',statement_timestamp(),'UTC'),statement_timestamp(),1)
      ON CONFLICT(scope,category,slot) DO UPDATE SET
        attempts=CASE WHEN operation_failures.hour_start=excluded.hour_start
          THEN operation_failures.attempts+1 ELSE 1 END,
        hour_start=excluded.hour_start,last_seen=greatest(operation_failures.last_seen,excluded.last_seen)
      WHERE operation_failures.hour_start<=excluded.hour_start`,[series.scope,series.category]);
  }catch{log('operation_counter_unavailable',mode)}
}

export async function operationHealth(tx,launch,now){
  const c=tx.runtime;
  const {rows:[summary]}=await tx.query(`SELECT statement_timestamp() AS observed,
    (SELECT count(*)::int FROM verification_cases WHERE state IN ('submitted','under_review')) AS verification,
    (SELECT count(*)::int FROM background_jobs WHERE status='pending') AS pending,
    (SELECT count(*)::int FROM campaigns WHERE state='scheduled' AND free_recruitment
      AND recruit_start<=$1 AND recruit_end>$1) AS waiting`,[now]);
  const {rows:failures}=await tx.query(`SELECT scope,category,sum(attempts)::float8 AS count,max(last_seen) AS latest
    FROM operation_failures WHERE hour_start>=date_trunc('hour',statement_timestamp(),'UTC')-interval '23 hours'
      AND hour_start<=statement_timestamp()
    GROUP BY scope,category ORDER BY latest DESC,scope,category`);
  const mail=launch.authMail??await authMailHealth(tx);
  const local=c.mode==='test'&&!c.hosted;
  const services={
    identity:local&&c.auth?'local':c.auth&&authorized(c,'identity')?'startup':'blocked',
    storage:local?'local':c.evidenceApproved&&authorized(c,'evidence')?'configured':'blocked',
    mail:local?'local':authorized(c,'email')?'configured':'blocked'
  };
  return {...summary,failures,mail,services,free:!!c.freeRecruitment};
}
