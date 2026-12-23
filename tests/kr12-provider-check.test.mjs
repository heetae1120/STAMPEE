import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {providerIssues} from '../scripts/kr12-runtime.mjs';
import {identityProvider} from '../server/auth/provider.mjs';
import {evidenceStorage} from '../server/storage.mjs';
import {config} from '../server/config.mjs';

const settings='/auth/v1/settings',admin='/auth/v1/admin/users',bucket='/storage/v1/bucket/stampy-private';
const responses={
  [settings]:{disable_signup:true,mailer_autoconfirm:false,external:{email:true,anonymous_users:false}},
  [admin]:{users:[]},
  [bucket]:{id:'stampy-private',name:'stampy-private',public:false}
};

for(const [failed,issues,paths] of [
  [settings,['AUTH_SETTINGS'],[settings]],
  [admin,['AUTH_ADMIN_ACCESS'],[settings,admin]],
  [bucket,['PRIVATE_BUCKET'],[settings,admin,bucket]],
  [null,[],[settings,admin,bucket]]
]){
  test('KR12 · 읽기 전용 사전 검증 순서와 최초 실패 지점 · '+(issues[0]??'통과'),async()=>{
    const env={
      APP_ENV:'staging',APP_BASE_URL:'https://example.onrender.com',
      DATABASE_URL:'postgresql://stampy_runtime.example@pool.invalid/postgres',DATABASE_SCHEMA:'stampy',
      SUPABASE_URL:'https://example.supabase.co',AUTH_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',
      STORAGE_PROVIDER:'supabase',EVIDENCE_STORAGE_APPROVED:'true',
      SUPABASE_SERVER_SECRET_KEY:'sb_secret_'+randomUUID(),SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+randomUUID(),
      AUTH_SEND_ENABLED:'true',EMAIL_FROM:'auth@example.org',RESEND_API_KEY:randomUUID()
    };
    const c=config(env),calls=[];
    const transport=async(url,init)=>{
      const path=new URL(url).pathname;
      const key=path===settings?env.SUPABASE_PUBLISHABLE_KEY:env.SUPABASE_SERVER_SECRET_KEY;
      calls.push([path,init.method??'GET',new Headers(init.headers).get('apikey')===key]);
      if(path===failed)return Response.json({message:'private detail'},{status:403});
      return Response.json(responses[path]);
    };
    const result=await providerIssues(()=>identityProvider(c,env,transport),()=>evidenceStorage(c,env,undefined,transport));
    assert.deepEqual(result,issues);
    assert.deepEqual(calls,paths.map(path=>[path,'GET',true]));
  });
}
