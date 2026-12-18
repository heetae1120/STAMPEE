import {test} from 'node:test';
import assert from 'node:assert/strict';
import {X509Certificate} from 'node:crypto';
import {createSecureContext} from 'node:tls';
import {databaseTLS,failureKind} from '../server/hosted-connection.mjs';

test('Supabase trust is scoped to the given DB endpoint and still verifies identity',()=>{
  for(const host of ['aws-0-ap-northeast-2.pooler.supabase.com','db.example.supabase.co']){
    const tls=databaseTLS('postgres://'+host+':5432/postgres','verify-full');
    assert.equal(tls.servername,host);
    assert.equal(tls.rejectUnauthorized,true);
    assert.doesNotThrow(()=>createSecureContext(tls));
    const root=new X509Certificate(tls.ca.at(-1));
    assert(root.ca&&root.verify(root.publicKey));
    assert.equal(root.fingerprint256,'80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA');
  }
  for(const host of ['db.example.invalid','db.example.supabase.co.invalid','pooler.supabase.com.invalid','x.pooler.supabase.com.other']){
    assert.deepEqual(databaseTLS('postgres://'+host+'/postgres','verify-full'),{rejectUnauthorized:true});
  }
  assert.equal(databaseTLS('postgres://127.0.0.1/stampy_test','disable'),false);
});
test('startup diagnostics allow only fixed categories',()=>{
  assert.equal(failureKind({code:'42501',message:'test-private-url'}),'42501');
  assert.equal(failureKind({code:'private',message:'not to be logged'}),'other');
  assert.equal(failureKind(new Error('Pending migration: test-private-value')),'schema_incomplete');
  assert.equal(failureKind(new Error('Tenant or user not found')),'pooler_target');
});
