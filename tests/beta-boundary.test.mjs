import test from 'node:test';
import assert from 'node:assert/strict';
import {assertBetaRuntime,assertBetaDatabase} from '../server/beta-boundary.mjs';

const hosted={mode:'staging',hosted:true,privateBeta:false};

test('neither hosted environment accepts a private flag as release approval',()=>{
  for(const mode of ['staging','production']){
    assert.throws(()=>assertBetaRuntime({...hosted,mode,privateBeta:true,selected:{STORAGE:'supabase'}}),
      /Private enrollment review required/);
    assert.doesNotThrow(()=>assertBetaRuntime({...hosted,mode}));
  }
});

test('local test and development workers keep their own invitation modes',async()=>{
  const db={query:()=>assert.fail('no hosted lookup for local fixtures')};
  for(const mode of ['test','development'])for(const privateBeta of [true,false]){
    const c={mode,hosted:false,privateBeta};
    assertBetaRuntime(c);
    await assertBetaDatabase(db,c);
  }
});

test('ordinary hosted startup checks unused links, historical grants and completed signups',async()=>{
  const db={query:async sql=>{
    assert.match(sql,/FROM auth_links WHERE purpose='private-beta'/);
    assert.doesNotMatch(sql,/expires_at/);
    assert.match(sql,/UNION ALL\s+SELECT 1 FROM audit_events WHERE action='beta.allow'\s+OR/);
    assert.match(sql,/action='beta.signup' AND changes->>'privateBeta'='true'/);
    return {rowCount:1};
  }};
  for(const mode of ['staging','production'])
    await assert.rejects(assertBetaDatabase(db,{...hosted,mode}),/Private database binding required/);
});

test('only a clean result allows ordinary hosted startup',async()=>{
  await assertBetaDatabase({query:async()=>({rowCount:0})},hosted);
  await assert.rejects(assertBetaDatabase({query:async()=>({})},hosted),/Private database binding required/);
  await assert.rejects(assertBetaDatabase({query:async()=>{throw Error('unavailable')}},hosted),/unavailable/);
});
