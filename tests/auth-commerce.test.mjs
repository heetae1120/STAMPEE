import test from 'node:test';
import assert from 'node:assert/strict';
import {lab} from './helpers/identity.mjs';
import {examples} from '../server/commerce/catalog.mjs';

const adminPath='/admin/console/commerce/',base='/business/commerce/';
test('No automatic sale seeds, append-only offers and stale editor protection',async t=>{
 const {request:r,member,admin,db}=await lab(t);
 await member('brand','business');await admin();
 assert.deepEqual((await r('brand',base+'catalog')).products,[]);
 await r('ops',adminPath+'samples',{});
 const initial=examples()[0];
 await r('ops',adminPath+'catalog',initial,409);
 await r('ops',adminPath+'catalog',{...initial,version:1,spec:{...initial.spec,active:false}});
 assert.equal((await r('brand',base+'catalog')).products.length,2);
 assert.equal((await r('ops',adminPath+'catalog')).versions.length,4);
 await assert.rejects(db.exec('DELETE FROM commerce_versions'),{code:'P0001'});
});
