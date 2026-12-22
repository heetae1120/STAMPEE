// Restored rehearsal databases must never run the job scheduler or dispatchers.
// Check the database actually selected by the connection, not an environment label.
export async function assertWorkerTarget(db,mode){
  const {rows:[row]}=await db.query(`SELECT current_database() AS name,
    (SELECT mode FROM runtime_environment) AS mode`);
  if(!row||row.mode!==mode||row.name.startsWith('stampy_test_restore_'))
    throw Error('Worker database not eligible');
}

// Compare to the database statement clock. A heartbeat committed during a
// long request can legitimately be newer than the transaction start time.
export async function workerPulse(db){
  const {rows:[pulse]}=await db.query(`SELECT seen_at,CASE
    WHEN seen_at>statement_timestamp() THEN 'future'
    WHEN seen_at<=statement_timestamp()-interval '2 minutes' THEN 'stale'
    ELSE 'fresh' END AS state FROM worker_pulse WHERE worker='main'`);
  return pulse??{seen_at:null,state:'missing'};
}
