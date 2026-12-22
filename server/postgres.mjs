import pg from 'pg';
import {databaseTLS} from './hosted-connection.mjs';
import { migrate, openDatabase } from './db.mjs';

// Only connection-level failures are eligible for a fresh worker cycle.
// User writes and in-flight transactions are never replayed here.
export function transientDatabaseError(error){
  return ['ECONNREFUSED','ECONNRESET','ETIMEDOUT','EPIPE','EAI_AGAIN','57P01','57P02','57P03','53300',
    '08000','08001','08003','08006'].includes(error?.code)||
    ['Connection terminated due to connection timeout','Connection terminated unexpectedly','Connection terminated','timeout exceeded when trying to connect'].includes(error?.message);
}

// No session state or named prepared statements required between transactions.
export function postgres({url,max,ssl,schema:configured},schema=configured??'public'){
  if(!url || !/^[a-z_][a-z0-9_]*$/.test(schema)) throw Error('Invalid database target');
  const pool=new pg.Pool({connectionString:url,max,connectionTimeoutMillis:5000,
    ssl:databaseTLS(url,ssl)});
  pool.on('error',()=>console.error(JSON.stringify({event:'pool_connection_lost'})));
  async function transaction(run){
    const client=await pool.connect();
    // pg-pool detaches its idle listener while a client is checked out. A
    // disconnect between queries (e.g. awaiting a renderer) is an event, not
    // a rejected query promise. Quarantine this connection until release.
    let discard=false,lost;
    const onLost=error=>{discard=true;lost=error};
    client.on('error',onLost);
    try{
      await client.query('BEGIN');
      await client.query('SET LOCAL search_path TO "'+schema+'"');
      await client.query("SET LOCAL statement_timeout='60s'");
      const query=(sql,args)=>lost?Promise.reject(lost):client.query(sql,args);
      const value=await run({query,exec:query,native:true});
      await query('COMMIT');
      return value;
    }catch(error){
      if(!lost)try{await client.query('ROLLBACK')}catch{discard=true}
      throw lost??error;
    }finally{
      client.removeListener('error',onLost);
      client.release(discard);
    }
  }
  const query=(sql,args)=>transaction(tx=>tx.query(sql,args));
  return {transaction,query,exec:query,close:()=>pool.end(),native:true};
}
export async function connect(c,apply=!c.hosted){
  if(!c.url){
    if(c.hosted) throw Error('PostgreSQL required');
    return openDatabase(c.location);
  }
  const db=postgres(c);
  try{await migrate(db,{checkOnly:!apply,mode:c.mode});return db}
  catch(error){await db.close();throw error}
}
