import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {config} from '../server/config.mjs';
import {connect} from '../server/postgres.mjs';
import {summary} from '../server/transfer.mjs';
import {seed} from '../server/db.mjs';
import {seedDevelopmentRewards,seedDevelopmentCampaigns} from '../server/fixtures.mjs';
import {createAppServer} from '../server/http.mjs';
const c=config();
if(c.mode!=='test'||!c.url||new URL(c.url).host!=='127.0.0.1:55432')throw Error('Local Compose only');
const suffix=randomBytes(6).toString('hex');
const src='stampy_test_src_'+suffix,dest='stampy_test_restore_'+suffix;
const file='.stampy-local/backups/'+suffix+'.dump';
const run=(cmd,args,input)=>execFileSync('docker',['compose','exec','-T','db',cmd,'-U','postgres',...args],{input});
const open=(name,apply)=>{const u=new URL(c.url);u.pathname='/'+name;return connect({...c,url:u.href},apply)};
run('createdb',[src]);
const a=await open(src,true);
let before;
try{
  await seed(a);await seedDevelopmentCampaigns(a);await seedDevelopmentRewards(a);
  await a.exec("INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES(gen_random_uuid(),'rookie',7,'restore check')");
  before=await a.transaction(summary);
  assert(before.counts.audit_events&&before.counts.campaigns&&before.stock.length);
  await mkdir('.stampy-local/backups',{recursive:true,mode:0o700});
  await writeFile(file,run('pg_dump',['-Fc',src]),{flag:'wx',mode:0o600});
}finally{await a.close()}
run('createdb',[dest]);
run('pg_restore',['--exit-on-error','--single-transaction','--no-owner','-d',dest],await readFile(file));
const b=await open(dest,false);
const server=createAppServer(b,{mode:'test'});
try{
  const after=await b.transaction(summary);
  assert.deepEqual(after,before);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/v1/campaigns');
  assert.equal(response.status,200);assert((await response.json()).data.length);
  console.log({file,src,dest,versions:after.versions.length,tables:Object.keys(after.counts).length,audit:after.counts.audit_events,ledger:after.ledger,stock:after.stock});
}finally{server.close();await b.close()}
