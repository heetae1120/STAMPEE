import {config} from '../server/config.mjs';
import {connect} from '../server/postgres.mjs';
import {snapshot,restore,summary} from '../server/transfer.mjs';
import {readFile,writeFile} from 'node:fs/promises';

const [action,file]=process.argv.slice(2);
const c=config();
if(c.hosted || !['inspect','export','dry-run','import'].includes(action))throw Error('Local transfer only');
if(['import','dry-run'].includes(action)&&(!c.url||c.mode!=='test'))throw Error('Use a fresh local PostgreSQL test database');
const db=await connect(c,false);
try{
  let report;
  if(action==='inspect')report=await db.transaction(summary);
  else if(action==='export'){
    const data=await snapshot(db);
    await writeFile(file,JSON.stringify(data),{mode:0o600,flag:'wx'});
    report=data.report;
  }else report=await restore(db,JSON.parse(await readFile(file,'utf8')),action==='dry-run');
  console.log(JSON.stringify({action,counts:report.counts,migrations:report.versions.length,
    stamps:report.ledger.reduce((sum,r)=>sum+Number(r.balance),0),items:report.stock.length,audit:report.audit}));
}finally{await db.close()}
