import {one} from '../records.mjs';
import {renderPdf} from './pdf.mjs';
import {reportHtml} from './template.mjs';

// Both the PostgreSQL download fallback and background renderer lock the
// snapshot before checking the cache. Authorization stays in reportPdf.
export async function renderStored(tx,id,actorId){
  const r=await one(tx,'SELECT * FROM generated_reports WHERE id=$1 FOR UPDATE',[id]);
  const ready=(await tx.query("SELECT bytes FROM report_renders WHERE report_id=$1 AND status='ready' LIMIT 1",[id])).rows[0];
  if(ready)return Buffer.from(ready.bytes);
  const bytes=await renderPdf(reportHtml(r.snapshot,id),{footer:'STAMPEE · '+r.snapshot.organization+' · '+id.slice(0,8)});
  await tx.query("INSERT INTO report_renders(report_id,format,status,bytes,created_by) VALUES($1,'pdf','ready',$2,$3)",[id,bytes,actorId??r.created_by]);
  return bytes;
}
