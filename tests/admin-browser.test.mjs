import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium, until } from './helpers/chromium.mjs';

const sections=['/admin','/admin/inbox','/admin/analytics','/admin/campaigns','/admin/premier','/admin/reviewers','/admin/business','/admin/rewards','/admin/support',
 '/admin/content','/admin/settings','/admin/permissions','/admin/audit','/admin/automation'];
// Every page has settled once it shows a heading, a permission notice or a load error.
const settled='document.querySelector(".ac-main h1, .ac-main [role=alert]") && !document.querySelector(".ac-main [role=status].biz-empty, .ac-main [role=status].ui-skeleton")';

test('admin console sections render for each role on desktop and mobile in Chromium',async t=>{
 const {api,cdp,evaluate,open,widthFits,errors,exceptions}=await chromium(t);
 const visit=async path=>{
   await open(path);
   await until(()=>evaluate(settled),path);
   return evaluate('({alert:document.querySelector(".ac-main [role=alert]")?.textContent??null,'+
     'menu:[...document.querySelectorAll(".ac-side a")].map(a=>a.getAttribute("href").replace("/STAMPY",""))})');
 };
 await open('/campaign-ops');
 await api('/dev/session',{id:'operator'});
 for(const [width,mobile] of [[1440,false],[390,true]]){
   await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile});
   for(const path of sections){
     const page=await visit(path);
     assert.equal(page.alert,null,path+' at '+width+'px');
     assert.deepEqual(page.menu,sections,'super admin sees every section');
     assert(await widthFits(),path+' fits '+width+'px');
   }
 }
 // A content manager only sees content sections; other pages show a permission notice, and the server agrees.
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await api('/dev/session',{id:'content-admin'});
 const content=await visit('/admin/content');
 assert.equal(content.alert,null);
 assert.deepEqual(content.menu,['/admin','/admin/content']);
 const rewards=await visit('/admin/rewards');
 assert.match(rewards.alert,/권한이 없어요/);
 assert.equal(await evaluate('fetch("/api/v1/admin/console/rewards").then(r=>r.status)'),403);
 // Reviewers never get the console: the page only offers to switch accounts, and the API refuses.
 await api('/dev/session',{id:'rookie'});
 await open('/admin/inbox');
 await until(()=>evaluate('Boolean(document.querySelector(".p2 > p > a[href$=\'/campaign-ops\']"))'),'account switch link');
 assert.equal(await evaluate('Boolean(document.querySelector(".ac-side"))'),false);
 assert.equal(await evaluate('fetch("/api/v1/admin/console/inbox").then(r=>r.status)'),403);
 assert.deepEqual(errors,[]);
 assert.deepEqual(exceptions.filter(e=>!/403|Forbidden|권한/.test(e)),[]);
});
