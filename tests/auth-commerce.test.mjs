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
import {calculate} from '../server/commerce/pricing.mjs';
test('KRW fractions, tax modes, option units, exact coupon, stale or duplicate selections',async t=>{
 const {member,request:r,admin}=await lab(t);
 await admin();await member('shop','business');
 const item=examples()[0];
 Object.assign(item.spec,{basePrice:11011,baseCount:1,reviewerPrice:1000,maxDays:10,extraDayPrice:500,channelPrice:200,
  options:[{id:'report',name:'보고서',amount:300,unit:'quantity',active:true,max:2}]});
 const product=await r('ops',adminPath+'catalog',item);
 const body={product:product.code,kind:'visit',count:3,days:9,channels:['blog','instagram'],options:[{id:'report',quantity:2}]};
 const quote=b=>r('shop',base+'quote',{...body,...b});
 assert.equal((await quote({total:1})).snapshot.total,16292);
 const coupon={family:'coupon',code:'OPEN',version:0,spec:{active:true,method:'percent',value:10,maxDiscount:2000,minimum:1,limit:1,perOrg:1,first:true,free:false}};
 await r('ops',adminPath+'catalog',coupon);
 const {snapshot:s}=await quote({coupon:'OPEN'});
 assert.deepEqual([s.subtotal,s.discount,s.supply,s.vat,s.total],[14811,1481,13330,1333,14663]);
 assert.equal(calculate({...product,spec:{...product.spec,tax:'included'}},body,null,'').vat,1346);
 await r('shop',base+'quote',{...body,options:[...body.options,...body.options]},422);
 await r('shop',base+'quote',{...body,count:6},422);
 await r('ops',adminPath+'catalog',{...item,version:1,spec:{...item.spec,basePrice:null}});
 assert.equal((await quote({})).snapshot.total,null);
});
