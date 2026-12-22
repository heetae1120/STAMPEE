import {randomBytes} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {SignJWT} from 'jose';
import {parseEnv} from 'node:util';
const dir='.stampy-local';
await mkdir(dir,{recursive:true,mode:0o700});
const key=()=>randomBytes(32).toString('hex');
const save=(file,values)=>writeFile(dir+'/'+file,Object.entries(values).map(([k,v])=>k+'='+v+'\n').join(''),{mode:0o600,flag:'wx'});
try{await save('compose.env',{LAB_PASSWORD:key(),LAB_JWT_SECRET:key()})}catch(e){if(e.code!=='EEXIST')throw e}
const {LAB_PASSWORD,LAB_JWT_SECRET}=parseEnv(await readFile(dir+'/compose.env','utf8'));
const database=new URL('postgresql://127.0.0.1:55433/stampy_test_identity');
database.username='postgres';
database.password=LAB_PASSWORD;
const jwt=role=>new SignJWT({role}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('30d').sign(Buffer.from(LAB_JWT_SECRET));
try{
  await save('auth.env',{APP_ENV:'test',PORT:3400,DATABASE_URL:database.href,
    AUTH_PROVIDER:'supabase',SUPABASE_AUTH_URL:'http://127.0.0.1:59999',EMAIL_PROVIDER:'outbox',
    SUPABASE_PUBLISHABLE_KEY:await jwt('anon'),SUPABASE_SERVER_SECRET_KEY:await jwt('service_role'),
    SESSION_SECRET:key(),ENCRYPTION_KEY:key(),STAMPY_CHROME:'/usr/bin/chromium'});
}catch(e){if(e.code!=='EEXIST')throw e}
console.log('Local lab configuration available in .stampy-local (existing files preserved).');
