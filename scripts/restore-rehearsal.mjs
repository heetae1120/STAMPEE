import {halted} from '../server/launch.mjs';

// Deliberately not a CLI. Only the disposable, newly created test copy can be changed.
export async function quarantineCopy(db,config,schema){
  const url=new URL(config.url);
  if(config.mode!=='test'||config.hosted||url.host!=='127.0.0.1:55433'||
    !/^\/stampy_test_restore_[a-f0-9]{32}$/.test(url.pathname)||!/^qa_[a-f0-9]{32}$/.test(schema))
    throw Error('Disposable test copy required');
  return db.transaction(async tx=>{
    const {rows:[target]}=await tx.query(`SELECT current_database() AS name,current_schema() AS schema,
      (SELECT mode FROM runtime_environment) AS mode`);
    if(target.name!==url.pathname.slice(1)||target.schema!==schema||target.mode!=='test')
      throw Error('Restore database mismatch');
    // Even without a worker, HTTP requests can advance campaigns or accept
    // signups. Close intake on this verified copy before any login drill.
    const keys=Object.keys(halted);
    const locked=await tx.query(`SELECT key,value FROM platform_settings
      WHERE key=ANY($1::text[]) ORDER BY key FOR UPDATE`,[keys]);
    if(locked.rowCount!==keys.length||locked.rows.some(r=>typeof r.value!=='boolean'))
      throw Error('Restore controls missing or invalid');
    const controls=await tx.query(`WITH changed AS (
        UPDATE platform_settings SET value=$1::jsonb->key,version=version+1,
          updated_by=NULL,updated_at=now()
        WHERE key=ANY($2::text[]) AND value IS DISTINCT FROM ($1::jsonb->key)
        RETURNING key,value,version
      )
      INSERT INTO platform_setting_versions(key,value,version,reason)
        SELECT key,value,version,'복원 훈련 격리' FROM changed`,[JSON.stringify(halted),keys]);
    for(const table of ['oauth_flows','login_sessions','dev_sessions','auth_links','evidence_tickets'])
      await tx.query('DELETE FROM '+table);
    await tx.query('UPDATE measurement_sessions SET digest=gen_random_uuid()::text');
    await tx.query("DELETE FROM worker_pulse WHERE worker='main'");
    // Ready to send is not permission to send on a restored copy. In-flight
    // work may have reached the provider and must never be retried blindly.
    const mail=await tx.query(`UPDATE transaction_mail SET changed_at=now(),
      state=CASE WHEN state='queued' THEN 'held' ELSE 'unknown' END
      WHERE state IN ('queued','sending')`);
    const auth=await tx.query(`UPDATE delivery_attempts SET updated_at=now(),
      state=CASE WHEN state='queued' THEN 'held' ELSE 'unknown' END
      WHERE state IN ('queued','sending')`);
    const tracking=await tx.query("UPDATE conversion_delivery SET state='unknown' WHERE state IN ('queued','sending')");
    return {mail:mail.rowCount,auth:auth.rowCount,tracking:tracking.rowCount,controls:controls.rowCount};
  });
}
