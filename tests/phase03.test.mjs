
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openDatabase,seed} from '../server/db.mjs';
import {createAppServer} from '../server/http.mjs';

test('Phase 03 business lifecycle, pricing, reports and tenant boundaries',async t=>{
 const db=await openDatabase('memory://');
 let now=new Date('2026-12-07T03:00:00Z');
 const errors=[];
 const server=createAppServer(db,{mode:'test',clock:()=>now,reportError:error=>errors.push(error)});
 t.after(async()=>{if(server.listening)await new Promise(resolve=>server.close(resolve));await db.close();});
 await seed(db);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const cookies={};
 async function call(who,path,body,status=200,method=body===undefined?'GET':'POST'){
   const res=await fetch(origin+'/api/v1'+path,{method,headers:{
     ...(cookies[who]?{cookie:cookies[who]}:{}),
     ...(body===undefined?{}:{origin,'content-type':'application/json'}),
   },body:body===undefined?undefined:JSON.stringify(body)});
   const json=await res.json();
   assert.equal(res.status,status,path+' '+JSON.stringify(json)+' '+errors.map(e=>e.message));
   if(res.headers.has('set-cookie'))cookies[who]=res.headers.get('set-cookie').split(';')[0];
   return json.data??json.error;
 }
 const at=hours=>new Date(Date.parse('2026-12-07T03:00:00Z')+hours*3600000).toISOString();
 for(const [who,id] of Object.entries({brand:'active-business',other:'new-business',ops:'operator',reviewer:'rookie'}))
   await call(who,'/dev/session',{id});
 await call('guest','/business/campaigns',undefined,401);
 await call('reviewer','/business/campaigns',undefined,403);
 await call('brand','/admin/business-directory',undefined,403);
 assert.equal((await call('brand','/me')).organization_id,'active-shop');
 const brands='/business/directory/brands', venues='/business/directory/venues', base='/business/campaigns';
 const brand=await call('brand',brands,{name:'가상 브랜드',category:'cafe',image:'https://example.test/brand.png',offering:'예시 메뉴'});
 const foreign=await call('other',brands,{name:'두 번째 조직',category:'food'});
 assert.deepEqual((await call('other',brands)).map(b=>b.id),[foreign.id]);
 await call('other',brands+'/'+brand.id,{version:1},404,'PATCH');
 const venueInput={brand_id:brand.id,name:'개발 매장',category:'cafe',address:'개발 환경 주소',region:'서울',latitude:37.51,longitude:127.02,hours:'11:00–18:00'};
 await call('brand',venues,{...venueInput,latitude:0,longitude:0},422);
 await call('brand',venues,{...venueInput,latitude:127,longitude:37.5},422);
 const venue=await call('brand',venues,venueInput);
 await call('other',venues,venueInput,404);
 const catalog=await call('guest','/services/products');
 assert.equal(catalog.length,7);
 const product=catalog.find(p=>p.id==='visit');
 const input={product:product.id,kind:'visit',channels:['blog','instagram'],count:8,days:23,support:'managed',production:'extended',service:'brief'};
 assert.equal((await call('guest','/services/estimate',input)).total,null);
 await call('ops','/admin/service-products/visit',{...product,configuration:{...product.configuration,
   basePrice:100000,reviewerPrice:10000,extraDayPrice:4000,channelPrices:{blog:0,instagram:7000,youtube:5000,shortform:5000},
   supportPrices:{standard:0,managed:11000},productionPrices:{standard:0,extended:13000},servicePrices:{none:0,brief:3000},
 }},200,'PATCH');
 const quote=await call('guest','/services/estimate',input);
 assert.equal(quote.total,172000);
 assert.equal(quote.version,2);
 await call('guest','/services/estimate',{...input,count:999},422);
 assert.equal((await call('ops','/admin/service-products/visit/versions')).length,2);
 await call('guest','/services/inquiries',{kind:'service',subject:'견적 문의',message:'가격 문의 테스트',name:'개발 업체',email:'demo@example.test',
   estimate:input,estimateVersion:1},409);
 await call('guest','/services/inquiries',{kind:'service',subject:'견적 문의',message:'가격 문의 테스트',name:'개발 업체',email:'demo@example.test',
   estimate:input,estimateVersion:2});
 const sticker=(await call('brand','/meta')).stickers[0].id;
 const draft={brand_id:brand.id,venue_id:venue.id,title:'=가상 방문 캠페인',kind:'visit',category:'cafe',quota:2,stamps:1,sticker_id:sticker,
   channels:['blog'],recruit_start:at(-1),recruit_end:at(2),announce_at:at(3),experience_start:at(4),experience_end:at(8),review_due:at(30),
   image:'',gallery:[],offer:'메뉴 2인분',benefit:'예시 방문권',eligibility:[],conditions:[],mission:['제공 사실과 메뉴 사진'],keywords:[],notices:[],
   visit:{reservation:true,companions:1,excludedDays:[],menu:'예시 메뉴',extraCost:'없음'}};
 await call('brand',base,{...draft,mission:['긍정적인 후기를 필수로 작성하세요']},422);
 await call('brand',base,{...draft,brand_id:foreign.id},404);
 let c=await call('brand',base,draft);
 assert.equal(c.state,'draft');
 const detail=base+'/'+c.id, manage='/manage/campaigns/'+c.id;
 const report='/business/reports/'+c.id;
 await call('other',detail,undefined,404);
 await call('other',detail,{...draft,version:c.version},404,'PATCH');
 await call('other',report,undefined,404);
 await call('other',detail+'/candidates',{ids:[]},404);
 const submit=()=>call('brand',detail+'/submit',{version:c.version,reason:'검토를 요청합니다'});
 const move=(state,who='ops',status=200)=>call(who,manage+'/state',{state,version:c.version,reason:'개발 검수 사유'},status);
 c=await submit();
 c=await move('changes');
 c=await call('brand',detail,{...draft,version:c.version,offer:'수정된 메뉴 2인분'},200,'PATCH');
 c=await submit();
 await move('approved','brand',403);
 c=await move('approved');c=await move('open');
 const map=async()=>(await call('guest','/campaigns?kind=visit')).find(row=>row.id===c.id).mapEligible;
 assert.equal(await map(),false);
 const verify='/admin/business-venues/'+venue.id+'/verification';
 await call('ops',verify,{version:venue.version,verified:false,map_approved:true,reason:'검증 테스트'},422);
 let verified=await call('ops',verify,{version:venue.version,verified:true,map_approved:true,reason:'개발 위치 확인'});
 assert.equal(await map(),true);
 verified=await call('brand',venues+'/'+venue.id,{...venueInput,version:verified.version,longitude:127.03},200,'PATCH');
 assert.equal(verified.map_approved,false);
 await call('ops',verify,{version:verified.version,verified:true,map_approved:true,reason:'수정 위치 확인'});
 assert.equal(await map(),false,'예전 좌표의 공개가 자동 재개되면 안 된다');
 const application=await call('reviewer','/campaigns/'+c.id+'/applications',{channel:'blog',channelUrl:'https://blog.example.test/one',
   message:'신청',plan:'사진과 이용 과정',availability:'오전',agree:true});
 assert.equal((await call('brand',detail)).applicants[0].id,application.id);
 await call('other',detail+'?q=개발',undefined,404);
 await call('other','/business/applicants/'+application.id+'/bookmark',{bookmarked:true},404);
 await call('brand','/business/applicants/'+application.id+'/bookmark',{bookmarked:true});
 assert.equal((await call('brand',detail)).applicants[0].candidate.bookmarked,true);
 now=new Date(at(4));
 c=(await call('ops',manage)).campaign;
 c=await move('selecting');
 await call('brand',detail+'/candidates',{ids:[application.id]});
 assert((await call('ops',detail)).applicants[0].candidate.submitted_at);
 const selection={ids:[application.id],status:'selected',reason:'후보 승인'};
 await call('brand',manage+'/selection',selection,403);
 await call('ops',manage+'/selection',selection);
 c=await move('experiencing');
 const work='/manage/applications/'+application.id+'/experience';
 await call('brand',work,{action:'scheduled',scheduledAt:at(5),reason:'방문 확인'});
 await call('brand',work,{action:'completed',reason:'방문 완료'});
 const experience=(await call('brand',detail)).applicants[0];
 assert.equal(experience.experience_state,'completed');
 assert(!Object.hasOwn(experience,'shipping'));
 const submitted=await call('reviewer','/me/applications/'+application.id+'/review',{channel:'blog',url:'https://example.test/review',
   additional:['https://example.test/extra'],missions:[0],experienced:true,disclosed:true});
 await call('brand','/admin/reviews/'+submitted.id+'/decision',{decision:'approved'},403);
 await call('ops','/admin/reviews/'+submitted.id+'/decision',{decision:'approved',revision:submitted.revision,experienced:true,mission:true,disclosed:true});
 assert.equal((await call('brand',detail+'?review=approved')).applicants[0].content.url,'https://example.test/review');
 c=await move('reviewing');c=await move('completed');
 const result=await call('brand',report);
 assert.deepEqual([result.total,result.selected,result.experienced,result.submitted,result.approved,result.missionRate,result.competition,result.content.length],[1,1,1,1,1,1,.5,2]);
 const csv=await call('brand',report+'?format=csv');
 assert(csv.csv.includes("'=가상 방문 캠페인"));
 assert(csv.csv.includes('https://example.test/review'));
 const content=await call('brand',detail+'/content-export?channel=blog&review=approved');
 assert(content.csv.includes('https://example.test/extra'));
 await call('other',detail+'/content-export',undefined,404);
 let clone=await call('brand',detail+'/clone',{title:'방문 캠페인 재등록',recruit_start:at(60),quota:3});
 assert.notEqual(clone.id,c.id);
 assert.equal(clone.state,'draft');
 assert.equal(clone.quota,3);
 assert.equal((await call('brand',base+'/'+clone.id)).applicants.length,0);
 assert.equal((await call('brand','/business/reports/'+clone.id)).approved,0);
 clone=await call('brand',base+'/'+clone.id+'/submit',{version:clone.version,reason:'복제 후 재진행'});
 assert.equal(clone.state,'pending');
 const inquiry=await call('brand','/business/inquiries',{kind:'content',subject:'개발 콘텐츠 문의',message:'원문 확인을 요청해요',campaign_id:c.id,application_id:application.id});
 await call('other','/business/inquiries',{kind:'content',subject:'접근 검사',message:'접근 검사',campaign_id:c.id},404);
 await call('ops','/admin/business-inquiries/'+inquiry.id+'/reply',{state:'answered',message:'개발 콘솔에서 확인했어요.'});
 const replies=await call('brand','/business/inquiries');
 assert.equal(replies[0].replies[0].message,'개발 콘솔에서 확인했어요.');
 assert.deepEqual(await call('other','/business/inquiries'),[]);
 const dashboard=await call('brand',base+'?brand_id='+brand.id);
 assert.equal(dashboard.campaigns.length,2);
 assert.equal(dashboard.campaigns.find(row=>row.id===c.id).approved,1);
 const notices=await call('brand','/business/notifications');
 assert(notices.some(row=>row.kind==='inquiry'));
 assert(notices.some(row=>row.message.includes('결과 보고서')));
 await call('other','/me/notifications/'+notices[0].id+'/read',{},404);
 await call('brand','/me/notifications/'+notices[0].id+'/read',{});
 const delivery=await call('brand',base,{...draft,venue_id:null,title:'가상 배송 캠페인',kind:'delivery',category:'living',
   recruit_start:at(3),recruit_end:at(6),announce_at:at(7),experience_start:at(8),experience_end:at(10),review_due:at(30),
   delivery:{method:'가상 택배',options:['기본'],expectedAt:at(8),feePayer:'brand'},
 });
 const transition=(campaign,state,who='ops')=>call(who,'/manage/campaigns/'+campaign.id+'/state',
   {state,version:campaign.version,reason:'배송 시나리오'});
 let shipped=await transition(delivery,'pending','brand');
 shipped=await transition(await transition(shipped,'approved'),'open');
 const receiver=await call('reviewer','/campaigns/'+shipped.id+'/applications',{channel:'blog',channelUrl:'https://blog.example.test/one',
   message:'배송 신청',plan:'개봉과 제품 사용',agree:true});
 now=new Date(at(8));
 shipped=await transition((await call('ops',base+'/'+shipped.id)).campaign,'selecting');
 await call('ops','/manage/campaigns/'+shipped.id+'/selection',{ids:[receiver.id],status:'selected',reason:'배송 선정'});
 await transition(shipped,'experiencing');
 const shipPath='/manage/applications/'+receiver.id+'/experience';
 const shipping={action:'shipping_info',reason:'가상 수령 정보',shipping:{name:'가상 이름',address:'비공개 테스트 주소',phone:'000-0000-0000'}};
 await call('brand',shipPath,shipping,403);
 await call('ops',shipPath,shipping);
 await call('brand',shipPath,{action:'preparing',reason:'포장'});
 await call('brand',shipPath,{action:'shipped',reason:'택배 전달',tracking:'DEMO-PHASE03'});
 await call('brand',shipPath,{action:'received',reason:'수령'},403);
 await call('reviewer','/me/applications/'+receiver.id+'/experience',{action:'received',reason:'수령 확인'});
 await call('brand',shipPath,{action:'completed',reason:'체험 처리'});
 const deliveryView=(await call('brand',base+'/'+shipped.id)).applicants[0];
 assert.equal(deliveryView.tracking,'DEMO-PHASE03');
 assert.equal(deliveryView.shipping_registered,true);
 assert(!JSON.stringify(deliveryView).includes('비공개 테스트 주소'));
 await call('brand','/payments',{},404);
 assert.throws(()=>createAppServer(db,{mode:'production'}),/restricted/);
 assert.deepEqual(errors,[]);
});
