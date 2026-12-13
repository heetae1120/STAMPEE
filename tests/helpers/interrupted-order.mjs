import assert from 'node:assert/strict';
import {postgres} from '../../server/postgres.mjs';
import {config} from '../../server/config.mjs';
import {authentication} from '../../server/auth/index.mjs';
import {mockGateway} from '../../server/commerce/gateway.mjs';
import {createAppServer} from '../../server/http.mjs';
const [schema,now]=process.argv.slice(2),runtime=config();
assert(process.send&&runtime.mode==='test'&&new URL(runtime.url).host==='127.0.0.1:55433');
assert.match(schema,/^qa_[a-f0-9]{32}$/);
const db=postgres(runtime,schema);
runtime.gateway=mockGateway(db);
const charge=runtime.gateway.confirmPayment;
runtime.gateway.confirmPayment=async(...args)=>{
 await charge(...args);
 process.exit(43);
};
runtime.auth=await authentication(db,runtime);
const server=createAppServer(db,{mode:'test',runtime,clock:()=>new Date(now)});
server.listen(0,'127.0.0.1',()=>{
 runtime.origin='http://127.0.0.1:'+server.address().port;
 process.send(runtime.origin);
});
