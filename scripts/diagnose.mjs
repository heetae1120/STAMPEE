import {config,requirements} from '../server/config.mjs';
import {postgres} from '../server/postgres.mjs';
import {chromePath} from '../server/reports/pdf.mjs';
import {existsSync} from 'node:fs';

async function diagnose(){
  const c=config();
  const row=(service,provider,missing=[],status=null,checkedAt=null,error=null)=>({
    service,provider,environment:c.mode,configured:!missing.length,
    status:status??(missing.length?'NOT_CONFIGURED':'CONFIGURED'),checkedAt,error,canActivate:false,missing});
  const result=Object.entries(c.selected).map(([name,p])=>row(name,p,
    p==='disabled'?[name+'_PROVIDER']:requirements[name].filter(k=>!process.env[k]&&!['mock','outbox','local'].includes(p))));
  const available=existsSync(chromePath()||'');
  result.push(row('PDF','chromium',available?[]:['STAMPY_CHROME']));
  if(c.url){
    const db=postgres(c);
    let connected=false;
    try{
      await db.query('SELECT 1');
      connected=true;
      result.push(row('Database','postgres',[],c.hosted?'CONFIGURED':'LOCAL_VERIFIED',new Date()));
      const r=(await db.query('SELECT finished_at,last_error FROM background_jobs ORDER BY finished_at DESC NULLS LAST LIMIT 1')).rows[0];
      result.push(row('Worker','postgres',[],r?.last_error?'BLOCKED':'CONFIGURED',r?.finished_at??null,r?.last_error?'JOB_FAILED':null));
    }catch{
      if(!connected)result.push(row('Database','postgres',[],'BLOCKED',new Date(),'DB_UNAVAILABLE'));
      result.push(row('Worker','postgres',[],'BLOCKED',new Date(),'DB_OR_SCHEMA_UNAVAILABLE'));
      process.exitCode=1;
    }finally{await db.close()}
  }else result.push(row('Database','pglite'),row('Worker','postgres',['DATABASE_URL']));
  console.log(JSON.stringify(result,null,2));
}
diagnose().catch(()=>{console.error('INVALID_CONFIGURATION');process.exitCode=1});
