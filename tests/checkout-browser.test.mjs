import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {build} from 'esbuild';
import {chromium,until} from './helpers/chromium.mjs';

// The real callback component, under StrictMode, against a loopback-only order API.
// This exercises the redirect UX without loading an external SDK or sending a real PG request.
test('Card return in Chromium confirms a matching TEST order once and never repeats after a lost response',async t=>{
 const bundle=await build({stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`
   import {createRoot} from 'react-dom/client';
   import {StrictMode} from 'react';
   import Callback from './app/commerce/Orders';
   import {remember} from './app/commerce/checkout';
   window.remember=ref=>remember(sessionStorage,ref);
   if(location.pathname.startsWith('/checkout/'))createRoot(document.getElementById('root')).render(<StrictMode><Callback/></StrictMode>);
 `},jsx:'automatic',define:{__HOSTED__:'true',__STAMPY_PHASE02__:'false'},bundle:true,write:false});
 const order={id:randomUUID(),number:'ST_'+randomUUID(),total:33000,mode:'TEST',state:'pending',checkout_available:true};
 const ref={id:order.id,orderId:order.number,mode:order.mode,amount:order.total};
 const orderURL='/business/orders?id='+order.id;
 const confirmations=[];
 let loseResponse=false,orderUnavailable=false;
 const server=createServer(async(req,res)=>{
   const {pathname}=new URL(req.url,'http://127.0.0.1');
   if(pathname==='/script.js'){
     res.setHeader('content-type','text/javascript');
     res.end(bundle.outputFiles[0].contents);return;
   }
   if(pathname==='/api/v1/business/commerce/orders/'+order.id){
     if(orderUnavailable){res.writeHead(403);res.end('{}');return}
     res.end(JSON.stringify({data:order}));return;
   }
   if(pathname==='/api/v1/business/commerce/confirm'){
     let body='';for await(const part of req)body+=part;
     confirmations.push(JSON.parse(body));
     if(loseResponse){res.writeHead(503);res.end('{}');return}
     res.end(JSON.stringify({data:{id:order.id,state:'paid'}}));return;
   }
   res.setHeader('content-type','text/html; charset=utf-8');
   res.end('<!doctype html><base href="/"><div id="root"></div><script src="/script.js"></script>');
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>server.close());
 const origin='http://127.0.0.1:'+server.address().port;
 const {cdp,evaluate,exceptions}=await chromium(t,null,{origin});
 const begin=async()=>{
   await cdp('Page.navigate',{url:origin+'/'});
   await until(()=>evaluate('location.pathname==="/"&&typeof window.remember==="function"'),'checkout origin');
   await evaluate('window.remember('+JSON.stringify(ref)+')');
 };
 const data={orderId:order.number,paymentKey:randomUUID(),amount:order.total};
 const success=origin+'/checkout/success?'+new URLSearchParams(data);
 const notice=async msg=>until(()=>evaluate('location.search===""&&document.body?.innerText.includes('+JSON.stringify(msg)+')'),msg);
 await begin();await cdp('Page.navigate',{url:success});
 await until(()=>evaluate('location.pathname+location.search==='+JSON.stringify(orderURL)),'order detail');
 assert.deepEqual(confirmations,[data]);
 assert.equal(await evaluate('sessionStorage.length'),0);
 await cdp('Page.navigate',{url:success});
 await notice('주문을 확인할 수 없어요');
 await begin();order.mode='PRODUCTION';await cdp('Page.navigate',{url:success});
 await notice('주문을 확인할 수 없어요');order.mode='TEST';
 await begin();await cdp('Page.navigate',{url:origin+'/checkout/fail?code=PAY_PROCESS_CANCELED'});
 await notice('결제창을 닫았어요');
 assert.deepEqual(confirmations,[data]);
 for(const state of ['processing','paid','expired']){
   await begin();order.state=state;
   await cdp('Page.navigate',{url:success});
   await until(()=>evaluate('location.pathname+location.search==='+JSON.stringify(orderURL)),'existing order');
   assert.equal(await evaluate('sessionStorage.length'),0);
   assert.equal(confirmations.length,1);
 }
 order.state='pending';orderUnavailable=true;
 await begin();await cdp('Page.navigate',{url:success});
 await notice('주문을 불러오지 못했어요');
 assert.equal(await evaluate('sessionStorage.length'),0);
 assert.equal(confirmations.length,1);orderUnavailable=false;
 await begin();loseResponse=true;await cdp('Page.navigate',{url:success});
 await notice('승인 결과를 확인해 주세요');
 assert.equal(await evaluate('document.querySelector("a").getAttribute("href")'),orderURL);
 assert.equal(await evaluate('sessionStorage.length'),0);
 await cdp('Page.reload');await notice('주문을 확인할 수 없어요');
 assert.equal(confirmations.length,2);assert.deepEqual(exceptions,[]);
});
