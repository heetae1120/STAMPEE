import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connectWeb} from '../server/staging-cutover.mjs';

const owner={mode:'staging',hosted:true,origin:'https://stampy-staging.onrender.com',schema:'stampy'};
const pending=Error('Pending migration: 035_reward_delivery.sql');
test('owner startup waits only for the approved 034 boundary, always check-only',async()=>{
  let attempts=0;
  const db={};
  const open=async(c,apply)=>{
    assert.equal(apply,false);
    if(!attempts++)throw pending;
    return db;
  };
  assert.equal(await connectWeb(owner,open,async ms=>assert.equal(ms,5000)),db);
  assert.equal(attempts,2);
  let waits=0;
  await assert.rejects(connectWeb(owner,async()=>{throw pending},async()=>{waits++}),pending);
  assert.equal(waits,24);
});
test('other targets, mismatches and partial transitions always fail closed',async()=>{
  const unexpected=()=>assert.fail('unexpected wait');
  for(const delta of [{privateBeta:true},{publicSocial:true},{mode:'production'},{origin:'https://example.org'},{schema:'public'}]){
    await assert.rejects(connectWeb({...owner,...delta},async()=>{throw pending},unexpected),pending);
  }
  for(const error of [Error('Migration checksum changed: 034_profile_revisions.sql'),Error('Unexpected migration in database'),
    Error('Pending migration: 039_business_policy.sql'),Error('Database environment mismatch')]){
    await assert.rejects(connectWeb(owner,async()=>{throw error},unexpected),error);
  }
});
