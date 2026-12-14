import test from 'node:test';
import assert from 'node:assert/strict';
import {installTags} from '../app/data/tags.ts';
import {verificationTags,canIndex} from '../server/search.mjs';
import {conversionDelivery} from '../server/conversion-delivery.mjs';
import {setup,approve,pay} from './helpers/commerce.mjs';
import {randomUUID} from 'node:crypto';

test('tag sources are consent-specific, GTM excludes direct tags and withdrawal disables measurement',()=>{
 const cfg={analytics:false,ads:true,ga:'G-12345678',gtm:'GTM-123456',pixel:'123456789'};
 const active=new Set(),host={};
 const load=url=>{active.add(url);return ()=>active.delete(url)};
 installTags(cfg,host,load)();assert.equal(active.size,0);
 const remove=installTags({...cfg,analytics:true},host,load);
 assert.equal(active.size,1);assert.match([...active][0],/gtm\.js/);
 remove();assert.equal(active.size,0);
 const direct={...cfg,analytics:true,gtm:''};
 const clear=installTags({...direct,ads:false},host,load);
 assert.equal(active.size,1);assert(!host.fbq);clear();
 const revoke=installTags(direct,host,load);
 assert.equal(active.size,2);revoke();
 assert.equal(host['ga-disable-'+cfg.ga],true);
 assert.deepEqual(host.fbq.queue.at(-1),['consent','revoke']);
});
test('search ownership tags are limited to an approved indexable homepage',()=>{
 const env={GOOGLE_SITE_VERIFICATION:'synthetic-key',NAVER_SITE_VERIFICATION:'bad"><script>'};
 assert(!canIndex({hosted:true,origin:'https://demo.github.io',mode:'production'}));
 for(const p of [{path:'/login',robots:'index,follow'},{path:'/',robots:'noindex,nofollow'}])
  assert.equal(verificationTags(p,env),'');
 const html=verificationTags({path:'/',robots:'index,follow'},env);
 assert(html.includes('google-site-verification'));assert(!html.includes('script'));
});
test('external conversion queue excludes even an explicitly queued mock purchase and purges on withdrawal',async t=>{
 const ctx=await setup(t),{request:r,db,runtime}=ctx;
 const {version}=await r('brand','/tracking');
 await r('brand','/tracking',{version,analytics:true,ads:true});
 await pay(ctx,await approve(ctx));
 const added=await db.query("INSERT INTO conversion_delivery(event_id) SELECT id FROM measurement_events WHERE name='purchase'");
 assert.equal(added.rowCount,1);
 const env={MEASUREMENT_POLICY:version,META_GRAPH_VERSION:'v1.0',META_PIXEL_ID:'123456789',META_CAPI_ACCESS_TOKEN:randomUUID()};
 let calls=0;
 const transport=async()=>{calls++;return new Response()};
 assert.equal(await conversionDelivery(db,runtime,env,transport),'idle');
 assert.equal(await conversionDelivery(db,{hosted:true,mode:'production'},env,transport),'disabled');
 assert.equal(calls,0);
 await r('brand','/tracking',{analytics:false,ads:false});
 assert.equal((await db.query('SELECT 1 FROM conversion_delivery')).rowCount,0);
});
