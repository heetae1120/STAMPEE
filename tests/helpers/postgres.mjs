import {randomUUID} from 'node:crypto';
import {postgres} from '../../server/postgres.mjs';
import {config} from '../../server/config.mjs';
import {migrate} from '../../server/db.mjs';
export async function isolated(t,options){
  const c=config();
  if(c.mode!=='test'||!c.url)throw Error('Require local test DB');
  const schema='qa_'+randomUUID().replaceAll('-','');
  const admin=postgres(c);
  await admin.exec('CREATE SCHEMA '+schema);
  const db=postgres(c,schema);
  t.after(async()=>{
    try{
      await db.close();
      await admin.exec('DROP SCHEMA '+schema+' CASCADE');
    }finally{await admin.close()}
  });
  await migrate(db,options);
  return db;
}
