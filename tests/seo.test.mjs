import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,approve,pay,shop} from './helpers/commerce.mjs';
import {handlers} from '../server/jobs.mjs';
import {runOne} from '../server/queue.mjs';
import sharp from 'sharp';

test('anonymous HTML, canonical inventory and conditional structured data follow actual publication',async t=>{
 const ctx=await setup(t),{origin,request:r,clock,at,db}=ctx;
 const get=path=>fetch(origin+path);
 const body=async path=>{const res=await get(path);assert.equal(res.status,200,path);return res.text()};
 assert.match(await body('/robots.txt'),/Disallow: \/$/m);
 assert.doesNotMatch(await body('/sitemap.xml'),/<loc>/);
 for(const path of ['/login','/admin','/business','/my','/account','/checkout/success','/orders']){
   assert.match((await get(path)).headers.get('x-robots-tag'),/noindex/);
 }
 const c=await approve(ctx),path='/experiences/'+c.id;
 assert.equal((await get(path)).status,404);
 const paid=await pay(ctx,c);
 clock.now=new Date(at(2));
 await r('brand',shop+'orders/'+paid.id+'/publish',{});
 const {inventory,sitemap}=await import('../server/search.mjs');
 const pages=await db.transaction(tx=>inventory(tx,at(2)));
 const xml=sitemap(pages,'https://example.test',true);
 assert.match(xml,/\/regions\//);
 assert.match(xml,/\/categories\/cafe/);
 assert.match(xml,/\/partners\//);
 assert.match(xml,new RegExp(c.id));
 assert.doesNotMatch(xml,/admin|\/my|login|\/business|account|checkout|orders|verification/);
 const titles=new Set();
 for(const [,href] of xml.matchAll(/<loc>https:\/\/example.test([^<]+)<\/loc>/g)){
   const html=await body(href);
   const title=html.match(/<title>([^<]+)<\/title>/)[1];
   assert(!titles.has(title),title);titles.add(title);
   assert(html.includes('rel="canonical" href="'+origin+href+'"'));
   assert.match(html,/<h1[^>]*>[^<]+/);
   assert.match(html,/og:image/);
   assert.match(html,/<a href="\//);
   const graph=JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1])['@graph'];
   assert(!graph.some(v=>v['@type']==='Product'));
   assert(title.includes('STAMPEE 스탬피'));
   assert.equal(graph.find(v=>v['@type']==='BreadcrumbList').itemListElement[0].name,'STAMPEE');
   if(href==='/')assert.equal(graph.find(v=>v['@type']==='WebSite').name,'STAMPEE');
   if(href==='/faq'){
     const faq=graph.find(v=>v['@type']==='FAQPage');
     assert(faq.mainEntity.length>=13);
     for(const q of faq.mainEntity)assert(html.includes('<p>'+q.acceptedAnswer.text+'</p>'));
   }
 }
 assert(titles.size>=11);
 const image=await sharp(Buffer.from(await (await get('/assets/app/share.png')).arrayBuffer())).metadata();
 assert.equal(image.width,1200);assert.equal(image.height,630);
 clock.now=new Date(at(2000));
 assert.match(await body(path),/모집 마감/);
 assert(!sitemap(await db.transaction(tx=>inventory(tx,at(2000))),origin,true).includes(c.id));
});

test('CMS publish permission, safe SEO snapshots, scheduling and expiry',async t=>{
 const {origin,request:r,db}=await setup(t);
 const api='/admin/console/content';
 const spec={kind:'guide',slug:'first-review',title:'첫 리뷰',body:[{type:'paragraph',text:'약속한 일정을 확인해요.'}],
   seo:{topic:'reviewer',summary:'체험 전 확인하기',title:'리뷰어 안내',description:'미션 확인 순서',index:true}};
 await r('brand',api,spec,403);
 for(const seo of [{canonical:'//invalid.test'},{image:'https://invalid.test'},{title:'<b>제목</b>'}]){
   await r('ops',api,{...spec,seo:{...spec.seo,...seo}},422);
 }
 const e=await r('ops',api,spec);
 const path=api+'/'+e.id;
 const get=()=>fetch(origin+'/guides/'+spec.slug);
 assert.equal((await get()).status,404);
 await r('ops',path+'/publish',{version:1,schedule:new Date(Date.now()+60000).toISOString()});
 assert.equal((await get()).status,404);
 await db.exec("UPDATE background_jobs SET run_at=now() WHERE kind='cms'");
 assert.equal((await runOne(db,handlers({}))).status,'done');
 const html=await (await get()).text();
 assert.match(html,/리뷰어 안내/);assert.match(html,/약속한 일정/);
 await r('ops',path,{...spec,version:1,title:'미게시 수정',publishUntil:new Date(Date.now()+1000).toISOString()},200,'PATCH');
 assert.doesNotMatch(await (await get()).text(),/미게시 수정/);
 await r('ops',path+'/unpublish',{version:2});
 assert.equal((await get()).status,404);
});
