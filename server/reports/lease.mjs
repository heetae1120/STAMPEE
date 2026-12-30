import {randomUUID} from 'node:crypto';
import {notify,one} from '../records.mjs';
import {reportHtml} from './template.mjs';
import {renderPdf} from './pdf.mjs';

const ready="SELECT 1 FROM report_renders WHERE report_id=$1 AND status='ready'";
export async function reserveRender(tx,job){
  const token=randomUUID();
  if(job.attempts>=3){
    await tx.query(`UPDATE background_jobs SET status='failed',last_error='RENDER_LEASE_EXPIRED',
      render_token=NULL,lease_until=NULL,finished_at=now() WHERE id=$1`,[job.id]);
    return {id:job.id,kind:'pdf',status:'failed'};
  }
  await tx.query(`UPDATE background_jobs SET attempts=attempts+1,render_token=$2,
    lease_until=clock_timestamp()+interval '150 seconds' WHERE id=$1`,[job.id,token]);
  return {id:job.id,report:job.payload.id,token};
}

export async function renderSnapshot(row){
  return renderPdf(reportHtml(row.snapshot,row.id),{footer:'STAMPEE · '+row.snapshot.organization+' · '+row.id.slice(0,8)});
}

export async function completeRender(db,{id,report,token},render){
  let source,bytes,error=false;
  try{
    source=await one(db,'SELECT id,created_by,snapshot FROM generated_reports WHERE id=$1',[report]);
    if(!(await db.query(ready,[report])).rows.length){
      bytes=await render(structuredClone(source));
      if(!Buffer.isBuffer(bytes)||bytes.subarray(0,5).toString()!=='%PDF-'||bytes.length>32*1024*1024)throw Error('Bad PDF');
    }
  }catch{error=true}
  return db.transaction(async tx=>{
    const job=(await tx.query(`SELECT attempts FROM background_jobs WHERE id=$1 AND render_token=$2
      AND status='pending' AND lease_until>clock_timestamp() FOR UPDATE`,[id,token])).rows[0];
    if(!job)return {id,kind:'pdf',status:'superseded'};
    await tx.exec('SAVEPOINT publish_pdf');
    try{
      if(error)throw Error('Render failed');
      await one(tx,'SELECT id FROM generated_reports WHERE id=$1 AND created_by=$2 AND snapshot=$3::jsonb FOR UPDATE',
        [report,source.created_by,JSON.stringify(source.snapshot)]);
      if(!(await tx.query(ready,[report])).rows.length)
        await tx.query("INSERT INTO report_renders(report_id,format,status,bytes,created_by) VALUES($1,'pdf','ready',$2,$3)",[report,bytes,source.created_by]);
      await notify(tx,source.created_by,'report',report,'결과 보고서를 내려받을 수 있어요.','report:'+report);
    }catch{
      await tx.exec('ROLLBACK TO SAVEPOINT publish_pdf');
      error=true;
    }
    const status=error?(job.attempts>=3?'failed':'pending'):'done';
    await tx.query(`UPDATE background_jobs SET render_token=NULL,lease_until=NULL,status=$2,
      last_error=$3,finished_at=CASE WHEN $2='pending' THEN NULL ELSE clock_timestamp() END,
      run_at=CASE WHEN $2='pending' THEN clock_timestamp()+interval '10 seconds'*attempts ELSE run_at END WHERE id=$1`,
      [id,status,error?'HANDLER_FAILED':null]);
    return {id,kind:'pdf',status};
  });
}
