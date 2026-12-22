import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {identityProvider} from '../server/auth/provider.mjs';
import {config} from '../server/config.mjs';
import {authorized} from '../server/activation.mjs';

function fixture(){
  return {APP_ENV:'staging',APP_BASE_URL:'https://example.onrender.com',
    DATABASE_URL:'postgresql://stampy_runtime.example@pool.invalid:5432/postgres',DATABASE_SCHEMA:'stampy',
    SUPABASE_URL:'https://example.supabase.co',AUTH_PROVIDER:'supabase',EMAIL_PROVIDER:'resend',
    SUPABASE_SERVER_SECRET_KEY:'sb_secret_'+randomUUID(),SUPABASE_PUBLISHABLE_KEY:'sb_publishable_'+randomUUID(),
    AUTH_SEND_ENABLED:'true',EMAIL_FROM:'onboarding@resend.dev',RESEND_API_KEY:randomUUID()};
}

test('unreviewed target cannot enable auth via flags or credentials',()=>{
  for(const APP_ENV of ['staging','production']){
    const c=config({...fixture(),APP_ENV,PUBLIC_SIGNUP_ENABLED:'true'});
    for(const cap of ['identity','email','signup','social','payment'])assert.equal(authorized(c,cap),false);
  }
});

test('admin readiness makes one read-only request with the server key, never returns users',async()=>{
  const e=fixture();
  let calls=0;
  const provider=identityProvider(config(e),e,async(url,init)=>{
    calls++;
    assert.equal(init.method,'GET');
    assert.equal(init.redirect,'error');
    assert.equal(new URL(url).origin,e.SUPABASE_URL);
    assert.equal(new URL(url).pathname,'/auth/v1/admin/users');
    assert.equal(new URL(url).searchParams.get('per_page'),'1');
    assert.equal(new Headers(init.headers).get('apikey'),e.SUPABASE_SERVER_SECRET_KEY);
    return Response.json({users:[]});
  });
  assert.equal(await provider.checkAdminAccess(),undefined);
  assert.equal(calls,1);
});

test('reject unauthorized credentials without disclosing the provider response',async()=>{
  const e=fixture();
  const provider=identityProvider(config(e),e,async()=>Response.json({message:'private'},{status:401}));
  await assert.rejects(provider.checkAdminAccess(),{message:'Auth admin access unavailable'});
});
