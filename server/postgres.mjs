import pg from 'pg';
import { migrate, openDatabase } from './db.mjs';

// No session state or named prepared statements required between transactions.
export function postgres({url,max,ssl},schema='public'){
  if(!url || !/^[a-z_][a-z0-9_]*$/.test(schema)) throw Error('Invalid database target');
  const pool=new pg.Pool({connectionString:url,max,connectionTimeoutMillis:5000,
    ssl:ssl==='verify-full'?{rejectUnauthorized:true}:false});
  pool.on('error',()=>console.error(JSON.stringify({event:'pool_connection_lost'})));
  async function transaction(run){
    const client=await pool.connect();
    let discard=false;
    try{
      await client.query('BEGIN');
      await client.query('SET LOCAL search_path TO "'+schema+'"');
      await client.query("SET LOCAL statement_timeout='60s'");
      const query=(sql,args)=>client.query(sql,args);
      const value=await run({query,exec:query,native:true});
      await client.query('COMMIT');
      return value;
    }catch(error){
      try{await client.query('ROLLBACK')}catch{discard=true}
      throw error;
    }finally{client.release(discard)}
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
