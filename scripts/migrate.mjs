import {config} from '../server/config.mjs';
import {connect} from '../server/postgres.mjs';
const c=config();
if(!c.url || (c.hosted && process.env.APPROVE_MIGRATION!==c.mode))throw Error('Explicit migration target required');
const db=await connect(c,true);
try{console.table((await db.query('SELECT name,checksum FROM schema_migrations ORDER BY name')).rows)}
finally{await db.close()}
