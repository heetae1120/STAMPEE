// Portable snapshots for small, trusted, non-production databases only.
// SQL identifiers come from the destination catalog, never from the file.
import {isDeepStrictEqual} from 'node:util';
const skip=new Set(['operation_failures','measurement_sessions','measurement_events','worker_pulse','runtime_environment','schema_migrations','dev_sessions','email_outbox','background_jobs','worker_alerts']);
const defaults=new Set(['policy_versions','retention_rules','channel_rules','admin_roles','reviewer_levels','reviewer_achievement_definitions','reviewer_policy',
  'automation_rules','platform_setting_versions','platform_settings','service_products','service_product_versions']);
async function tables(tx){
  if((await tx.query('SELECT 1 FROM identity_runtime')).rows.length)throw Error('Identity databases cannot use portable snapshots');
  // Only identity databases can publish free listings. In portable snapshots the
  // nullable back-reference to campaign_terms must be empty, so load campaigns first.
  // The actual FK stays active during both dry runs and restores.
  if((await tx.query('SELECT 1 FROM campaigns WHERE free_review_version IS NOT NULL LIMIT 1')).rows.length)
    throw Error('Free publications require identity database backup');
  const rows=(await tx.query(`SELECT c.relname AS name, p.relname AS parent
    FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
    LEFT JOIN pg_constraint k ON k.conrelid=c.oid AND k.contype='f'
      AND NOT (c.relname='campaigns' AND k.conname='free_review_snapshot')
    LEFT JOIN pg_class p ON p.oid=k.confrelid
    WHERE c.relkind='r' AND ns.nspname=current_schema() ORDER BY c.relname`)).rows;
  const pending=new Set(rows.map(r=>r.name).filter(n=>!skip.has(n)));
  const out=[];
  while(pending.size){
    const name=[...pending].find(n=>!rows.some(r=>r.name===n&&r.parent!==n&&pending.has(r.parent)));
    if(!name|| !/^[a-z_]+$/.test(name))throw Error('Unsupported schema');
    pending.delete(name);out.push(name);
  }
  return out;
}
export async function summary(tx){
  const query=async sql=>(await tx.query(sql)).rows;
  const versions=await query('SELECT name,checksum FROM schema_migrations ORDER BY name');
  const ledger=await query('SELECT account_id,sum(amount)::text AS balance FROM stamp_ledger GROUP BY account_id ORDER BY account_id COLLATE "C"');
  const stock=await query(`SELECT reward_items.id,stock,coalesce(sum(delta),0)::int AS movements FROM reward_items
    LEFT JOIN reward_stock_movements ON item_id=reward_items.id GROUP BY reward_items.id ORDER BY reward_items.id COLLATE "C"`);
  const counts={};
  for(const name of await tables(tx))counts[name]=(await query('SELECT count(*)::int AS n FROM '+name))[0].n;
  const [audit]=await query("SELECT md5(string_agg(id::text,',' ORDER BY id)) AS digest FROM audit_events");
  if(ledger.some(r=>Number(r.balance)<0)||stock.some(r=>r.stock<0||r.stock!==r.movements))throw Error('Integrity mismatch');
  return {versions,counts,ledger,stock,audit};
}
export async function snapshot(db){
  return db.transaction(async tx=>{
    await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    const report=await summary(tx);
    const data={};
    for(const name of Object.keys(report.counts)){
      const omit=defaults.has(name)?" - 'created_at' - 'updated_at' - 'changed_at'":'';
      data[name]=(await tx.query('SELECT (to_jsonb(t)'+omit+')::text AS row FROM '+name+' t')).rows.map(r=>r.row).sort();
    }
    return {report,data};
  });
}
export async function restore(db,source,dryRun=true){
  const rollback=Error('dry run');
  let result;
  try{
    await db.transaction(async tx=>{
      const before=await summary(tx);
      if(!isDeepStrictEqual(before.versions,source.report.versions))throw Error('Migration mismatch');
      for(const [name,n] of Object.entries(before.counts)){
        const rows=source.data[name];
        if(!Array.isArray(rows)||rows.length!==source.report.counts[name])throw Error('Invalid snapshot');
        if(defaults.has(name)){
          const current=(await tx.query("SELECT (to_jsonb(t) - 'created_at' - 'updated_at' - 'changed_at')::text AS row FROM "+name+" t")).rows.map(r=>r.row).sort();
          if(!isDeepStrictEqual(current,rows))throw Error('Configuration review required: '+name);
          continue;
        }
        if(n)throw Error('Fresh target required');
        for(const row of rows)await tx.query('INSERT INTO '+name+' SELECT * FROM jsonb_populate_record(NULL::'+name+',$1)',[row]);
      }
      result=await summary(tx);
      if(!isDeepStrictEqual(result,source.report))throw Error('Record comparison failed');
      if(dryRun)throw rollback;
    });
  }catch(e){if(e!==rollback)throw e}
  return result;
}
