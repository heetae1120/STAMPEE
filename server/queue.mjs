import {reserveRender,completeRender} from './reports/lease.mjs';
export async function enqueue(tx,kind,key,payload={},runAt=new Date()){
  await tx.query(`INSERT INTO background_jobs(kind,dedupe_key,payload,run_at)
    VALUES($1,$2,$3,$4) ON CONFLICT(dedupe_key) DO NOTHING`,
    [kind,kind+':'+key,JSON.stringify(payload),runAt]);
}

// Holding a row lock until commit fences all DB effects. Disconnect rolls the
// transaction back, leaving the job immediately eligible on another worker.
export async function runOne(db,handlers){
  const result=await db.transaction(async tx=>{
    const job=(await tx.query(`SELECT * FROM background_jobs WHERE status='pending'
      AND run_at<=now() AND (lease_until IS NULL OR lease_until<=now()) ORDER BY run_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
    if(!job)return null;
    if(job.kind==='pdf'&&handlers.splitPdf)return reserveRender(tx,job);
    await tx.exec('SAVEPOINT work');
    let status='done';
    try{
      await handlers[job.kind](tx,job.payload,job.id);
    }catch{
      await tx.exec('ROLLBACK TO SAVEPOINT work');
      status=job.attempts>=2?'failed':'pending';
    }
    await tx.query(`UPDATE background_jobs SET status=$2,attempts=attempts+1,
      last_error=$3, finished_at=CASE WHEN $2='pending' THEN NULL ELSE clock_timestamp() END,
      run_at=CASE WHEN $2='pending' THEN clock_timestamp()+interval '10 seconds'*(attempts+1) ELSE run_at END
      WHERE id=$1`,[job.id,status,status==='done'?null:'HANDLER_FAILED']);
    return {id:job.id,status,kind:job.kind};
  });
  return result?.token?completeRender(db,result,handlers.pdf):result;
}
