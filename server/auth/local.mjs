import {config} from '../config.mjs';
import {connect} from '../postgres.mjs';
import {createAppServer} from '../http.mjs';
import {authentication} from './index.mjs';
import {log} from '../security.mjs';

const c=config();
if(c.mode!=='test'||!c.url)throw Error('Require isolated test DB');
const db=await connect(c);
c.auth=await authentication(db,c);
const app=createAppServer(db,{mode:c.mode,runtime:c,reportError:(_,id)=>log('api_error',c.mode,id)});
app.listen(c.port,'127.0.0.1',()=>console.log('STAMPY Auth '+c.origin));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close(()=>db.close()));

