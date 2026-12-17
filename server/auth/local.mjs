import {once} from 'node:events';
import {config} from '../config.mjs';
import {connect} from '../postgres.mjs';
import {createAppServer} from '../http.mjs';
import {attachAuth} from '../providers.mjs';
import {log} from '../security.mjs';

const local={PAYMENT_PROVIDER:'mock',PAYMENT_MODE:'MOCK',PAYMENT_ENABLED:'true',...process.env};
const c=config(local);
if(c.mode!=='test'||!c.url)throw Error('Require isolated test DB');
const db=await connect(c);
const auth=await attachAuth(db,c,{env:local});
const app=createAppServer(db,{mode:c.mode,runtime:c,reportError:(_,id)=>log('api_error',c.mode,id)});
app.listen(c.port,'127.0.0.1');
await once(app,'listening');
console.log('STAMPY Auth '+c.origin);
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close(()=>db.close()));

// A local-only companion can use the same lab and shut down with the server.
export {app,db,auth};
