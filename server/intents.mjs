import {randomUUID} from 'node:crypto';

// Reserve before BEGIN. A lost COMMIT acknowledgement cannot orphan a live object:
// publishing the internal reference and consuming the reservation are atomic.
export async function reserve(db,kind){
  const id=randomUUID();
  await db.query('INSERT INTO external_intents(id,kind) VALUES($1,$2)',[id,kind]);
  return id;
}
export async function consume(tx,id,kind){
  const result=await tx.query('DELETE FROM external_intents WHERE id=$1 AND kind=$2 RETURNING id',[id,kind]);
  if(!result.rows.length)throw Error('Reservation missing');
}

// Locked reservations are in flight. Never use a user-supplied identity or path.
export function recoverObject(db,objects){
  return db.transaction(async tx=>{
    const pending=(await tx.query(`SELECT id FROM external_intents WHERE kind='evidence'
      AND created_at<now()-interval '1 hour' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
    if(pending){
      if(!(await tx.query('SELECT 1 FROM private_evidence WHERE object_key=$1',[pending.id])).rows.length)
        await objects.remove(pending.id);
      await consume(tx,pending.id,'evidence');
      return true;
    }
    const tomb=(await tx.query(`SELECT id,object_key FROM private_evidence
      WHERE deleted_at IS NOT NULL AND size_bytes>0 AND NOT held ORDER BY deleted_at LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
    if(!tomb)return false;
    await objects.remove(tomb.object_key);
    await tx.query('UPDATE private_evidence SET size_bytes=0 WHERE id=$1',[tomb.id]);
    return true;
  });
}

// Reconcile only a matching server-written app_metadata UUID. Hosted removals
// require independent operator review and are never performed by this worker.
export async function recoverIdentities(db,provider){
  const pending=(await db.query(`SELECT id FROM external_intents WHERE kind='identity'
    AND created_at<now()-interval '1 hour' ORDER BY created_at LIMIT 100`)).rows;
  if(!pending.length)return {pending:0,review:0,removed:0};
  const found=await provider.matchReservations(new Set(pending.map(r=>r.id)));
  const counts={pending:pending.length,review:0,removed:0};
  for(const {id} of pending)await db.transaction(async tx=>{
    if(!(await tx.query("SELECT 1 FROM external_intents WHERE id=$1 AND kind='identity' FOR UPDATE SKIP LOCKED",[id])).rows.length)return;
    const subject=found.get(id);
    if(subject){
      const linked=(await tx.query('SELECT 1 FROM accounts WHERE auth_subject=$1',[subject])).rows.length;
      if(!linked){
        if(!provider.removeTestReservation){counts.review++;return}
        await provider.removeTestReservation(subject,id);
        counts.removed++;
      }
    }
    await consume(tx,id,'identity');
  });
  return counts;
}
