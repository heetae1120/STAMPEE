import test from 'node:test';
import assert from 'node:assert/strict';
import {journey,setClock} from '../scripts/journey.mjs';
import {config} from '../server/config.mjs';
import {postgres} from '../server/postgres.mjs';
import {until} from './helpers/chromium.mjs';
import {profile} from './helpers/journey.mjs';
import {readFile} from 'node:fs/promises';
import {info} from './helpers/compliance.mjs';

import {socialMember,checkSuspension} from './helpers/kr10.mjs';

for(const [free,social] of [[true,true],[true,false],[false,false]])test(social?'KR 10 · social registration through free recruitment, moderation and recovery':free?'KR 8.5 · six Chromium sessions, free recruitment without commerce':'KR 2 · six Chromium sessions, verified tenants, one campaign and persistent awards',async t=>{
  const lab=await journey({qa:true,owner:true,free,socialLab:social});
  assert.equal(lab.env.PAYMENT_MODE,free?'OFF':'MOCK');
  let db;
  t.after(async()=>{await db?.close();await lab.dispose()});
  lab.build();
  await lab.start();
  db=postgres(config(lab.env));
  const one=async sql=>(await db.query(sql)).rows[0];
  const expect=(sql,value)=>until(async()=>Object.values(await one(sql)??{})[0]===value,'database '+value);
  assert.equal((await one('SELECT COUNT(*)::int n FROM members')).n,0);
  const [admin,brand,other,first,second,third]=await Promise.all(
    ['owner','studio','workshop','paper','ink','brush'].map((name,i)=>profile(t,lab,name,[1440,390,1024,375,1440,430][i])));
  await admin.enroll();
  console.log('14.5 · owner and TOTP');
  if(social){
    socialMember(brand,'kakao',1,'studio');
    socialMember(other,'naver',1,'workshop');
    socialMember(first,'naver',2,'paper');
    socialMember(second,'kakao',2,'ink');
    socialMember(third,'naver',3,'brush');
  }
  await brand.signup(true,'가상담당',true);
  await brand.open('/account');
  await brand.submit('brand-profile',{description:'가상 작업실 설명'});
  const checkBrandProfile=()=>brand.check(
    'document.querySelector("[data-action=brand-profile] input[name=description]")?.value==="가상 작업실 설명"','brand profile');
  await checkBrandProfile();
  await expect('SELECT COUNT(*)::int FROM brand_profiles',1);
  if(social)await checkSuspension(admin,brand);
  await other.signup(true,'다른담당');
  await first.signup(false,'종이수집');
  await second.signup(false,'잉크수집');
  await third.signup(false,'붓수집');
  await first.open('/my/profile');await first.fields({bio:'가상 취미 기록'});await first.choose('프로필 저장');
  await first.check('document.querySelector("[name=bio]")?.defaultValue==="가상 취미 기록"','profile saved');
  await admin.open('/admin/members');
  await admin.has('[aria-label="가입 회원 목록"]');
  await expect('SELECT COUNT(*)::int FROM members',6);
  await expect("SELECT COUNT(*)::int FROM consent_events WHERE policy='marketing' AND accepted",1);
  await expect('SELECT COUNT(*)::int FROM stamp_ledger',0);
  await expect('SELECT COUNT(*)::int FROM user_stickers',0);
  await admin.sweep('membership');
  await first.sweep('profile','form:has([name=bio]) button');
  console.log('14.5 · two brands, three reviewers, reset, profiles');
  await brand.open('/business/brands');
  await brand.fields({name:'종이연구소',category:'cafe',offering:'종이 소식지'},'section.biz-panel');
  await brand.choose('등록');
  await brand.text('종이연구소');

  const title='종이 산책단',at=i=>new Date(Date.now()+i*86400000+9*3600000).toISOString().slice(0,10)+'T10:00';
  const dates={recruit_start:at(1),recruit_end:at(2),announce_at:at(3),experience_start:at(4),experience_end:at(5),review_due:at(6)};
  const state=s=>expect("SELECT state FROM campaigns WHERE title='종이 산책단'",s);
  const next=()=>brand.choose('다음 단계');
  async function draft(name,back=false,editor=brand){
    const brand=editor,next=()=>editor.choose('다음 단계');
    await brand.open('/business/campaigns/new');
    if(back){
      await brand.has('.biz-cover input[type=file]');
      const bytes=await readFile(lab.dir+'/sample.png','base64');
      await brand.js(`(()=>{
        const file=document.querySelector('.biz-cover input[type=file]'),dt=new DataTransfer();
        dt.items.add(new File([Uint8Array.from(atob('${bytes}'),c=>c.charCodeAt(0))],'sample.png',{type:'image/png'}));
        file.files=dt.files;file.dispatchEvent(new Event('change',{bubbles:true}));
      })()`);
      await brand.check('document.querySelector(".biz-cover img")?.naturalWidth>0','local preview');
    }
    await brand.fields({kind:'editorial',title:name,category:'cafe'},'.biz-wizard');
    await next();
    await brand.fields({offer:'소식지 한 부',benefit:'무료 열람'},'.biz-wizard');
    if(back){
      await brand.js('history.back()');
      await brand.has('[data-step]:first-of-type:not([hidden]) [name=title]');
      assert.equal(await brand.value('[name=title]'),name);
      await next();assert.equal(await brand.value('[name=benefit]'),'무료 열람');
    }
    await next();
    await brand.fields({quota:1,...dates},'.biz-wizard');
    await next();
    await brand.fields({mission:'기억에 남는 한 장면'},'.biz-wizard');
    await next();await brand.has('.biz-preview');
    if(back){
      await brand.check('document.querySelector(".biz-preview-photo")?.naturalWidth>0','final preview');
      await brand.sweep('draft','[value=draft]');
      await brand.has('button[value=review]:disabled');
    }
    await brand.choose('임시저장');
    await brand.text('임시저장했어요.');
  }
  await draft(title,true);
  await state('draft');
  assert.equal((await one("SELECT details->>'image' LIKE 'data:image/jpeg;base64,%' AS ok FROM campaigns")).ok,true);
  const campaign=await one('SELECT id,recruit_start,review_due FROM campaigns');
  assert.equal(campaign.recruit_start.toISOString(),new Date(at(1)+'+09:00').toISOString());
  await draft('다음 날 이어쓰기');
  if(social){
    await other.open('/business/brands');
    await other.fields({name:'네이버 실습',category:'cafe',offering:'원고'},'section.biz-panel');
    await other.choose('등록');await other.text('네이버 실습');
    await draft('네이버 브랜드 기록',false,other);
    await other.logout();await other.login();await other.open('/business/campaigns');await other.text('네이버 브랜드 기록');
  }
  await brand.logout();await brand.login();await brand.has('.biz-environment');
  console.log('15 · unverified drafts, history, UTC storage');
  const work='/business/campaigns/'+campaign.id;
  const manage='/manage/campaigns/'+campaign.id;
  const publicPath='/campaigns/'+campaign.id;
  await brand.denied(work+'/submit',403,'VERIFICATION_PENDING',{version:1,reason:'확인'});
  await other.denied(work,404,'NOT_FOUND');
  await first.denied(publicPath,404,'NOT_FOUND');
  async function verify(person,details,count){
    await person.open('/business/verification');
    await person.has('[name=proof]');
    const image=await readFile(lab.dir+'/sample.png','base64');
    await person.js(`(()=>{
      const transfer=new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob('${image}'),c=>c.charCodeAt(0))],'sample.png',{type:'image/png'}));
      document.querySelector('[name=proof]').files=transfer.files;
    })()`);
    await person.choose('증빙 올리기');await person.has('[name=files]');
    await person.fields(details,'.policy-flow');
    await person.choose('신청서 저장');
    await person.fields({consent:true});await person.choose('인증 신청하기');
    await person.text('신청 완료');
    await admin.open('/admin/verification');
    await admin.choose(details.name,'.ac-main a[href*="verification?id="]',true);
    const decision=async action=>{
      await admin.fields({action,reason:'가상 증빙 수동 검수'},'.ac-main');
      await admin.choose('검수 결과 저장');
    };
    await decision('start');await admin.has('[name=certificate]');
    await admin.choose('증빙 다운로드');
    await expect("SELECT count(*)::int FROM sensitive_access WHERE purpose='evidence.download'",count);
    await admin.fields({certificate:true,authority:true,duplicate:true},'.ac-main');
    await decision('approve');await admin.text('인증 승인');
  }
  await verify(brand,info,1);
  await verify(other,{...info,number:'0000000029',name:'다른 가상 상점'},2);
  await other.open('/business/campaigns');
  await other.has('.biz-environment');
  await other.denied(work,404,'NOT_FOUND');
  await expect("SELECT count(*)::int FROM organization_checks WHERE state='verified'",2);
  if(!free){
    await admin.open('/admin/commerce');
    await admin.choose('시험 상품 3개 등록');
    await admin.text('STARTER · v1');
    await admin.js(`document.querySelector('form:has([name=perOrg])').closest('details').open=true`);
    await admin.fields({code:'PAPER',method:'percent',value:100,minimum:1,maxDiscount:49000,limit:1,perOrg:1,
      product:'STARTER',first:true,free:true,active:true},'form:has([name=perOrg])');
    await admin.choose('새 버전 저장','form:has([name=perOrg]) button');
    await admin.text('PAPER · v1');
    console.log('15 · verified and coupon issued');
  }
  const desk='/admin?campaign='+campaign.id;
  async function submit(benefit){
    await brand.open('/business/campaigns');
    await brand.choose(title,'a');
    await brand.choose('편집 및 검토 요청','a');
    await next();await brand.fields({benefit},'.biz-wizard');
    await next();await next();await next();
    await brand.text(benefit);
    await brand.choose('저장하고 검토 요청');
    await brand.text('운영자에게 검토를 요청했어요.');await state('pending');
  }
  async function move(to,reason='실습 업무 확인'){
    const form='form.p2-form:has(select[name=state])';
    if(to==='approved'){
      await admin.has(form+' [name=benefit]');
      assert.equal(await admin.js(`(()=>{const boxes=document.querySelectorAll('${form} input[type=checkbox]');boxes.forEach(x=>x.click());return boxes.length})()`),9);
    }
    await admin.fields({state:to,reason},form);
    await admin.choose('캠페인 상태 변경');await state(to);
    await admin.open(desk);await admin.text('기준 버전');
  }
  await submit('온라인 열람');
  await admin.open('/admin/campaigns');await admin.text('검수 대기 1건');
  await admin.choose(title,'a');await admin.text('기준 버전');
  await admin.sweep('moderation','form.p2-form:has(select[name=state]) button');
  await move('changes','추가 비용 명시');
  await expect("SELECT count(*)::int FROM audit_events WHERE reason='추가 비용 명시'",1);
  await brand.open(work);await brand.text('추가 비용 명시');
  await submit('온라인 열람 · 추가 비용 없음');
  await admin.open(desk);await admin.text('추가 비용 없음');
  await move('approved');
  assert.equal((await one('SELECT COUNT(*)::int n FROM sale_rights')).n,0);
  const approved=await one("SELECT version FROM campaigns WHERE state='approved'");
  await admin.denied(manage+'/state',403,'NO_ENTITLEMENT',{state:'scheduled',version:approved.version,reason:'구매 전 예약 확인'});
  await state('approved');
  await first.denied(publicPath,404,'NOT_FOUND');
  let sale;
  if(free){
    await brand.open(work);await brand.text('무료 모집 공개 또는 예약');
    assert(!await brand.js(`!!document.querySelector('a[href^="/business/shop"]')`));
    await other.denied(work+'/publish-free',404,'NOT_FOUND',{version:approved.version});
    await brand.sweep('free publication','form:has(button) button');
    await brand.choose('무료 모집 공개 또는 예약');await brand.text('무료 모집을 예약했어요.');
    await state('scheduled');
  }else{
    await brand.open(work);await brand.choose('확정 견적과 주문','a');
    await brand.choose('확정 견적 확인');
    await brand.text('0원 쿠폰을 적용하고 다시 견적을 확인하세요.');
    assert(!await brand.js('!!document.querySelector("[name=accept]")'));
    await brand.fields({coupon:'PAPER'});await brand.choose('확정 견적 확인');
    await brand.text('합계 0원');
    await brand.fields({accept:true});await brand.choose('주문 만들기');
    await brand.text('무료 프로모션');await brand.text('권리 배정');
    await state('approved');
    await brand.sweep('free order','form:has(button) button');
    await brand.choose('모집 공개 또는 예약');await brand.text('캠페인 예약');await state('scheduled');
    sale=await one('SELECT o.id,o.campaign_id,o.state,o.total,r.state entitlement FROM sale_orders o JOIN sale_rights r ON o.id=r.order_id');
    assert.equal(sale.state,'promotion');assert.equal(Number(sale.total),0);assert.equal(sale.campaign_id,campaign.id);
    assert.equal(sale.entitlement,'assigned');
  }
  const request={channel:'blog',channelUrl:'https://example.test/duplicate',message:'직접 신청',plan:'계획',agree:true};
  if(!free)await other.denied('/business/commerce/orders/'+sale.id,404,'NOT_FOUND');
  await first.denied(publicPath+'/applications',free?409:403,free?'INVALID_STATE':'NO_ENTITLEMENT',request);
  await first.logout();
  if(free){
    // Lose only the disposable worker's connection on the first attempted
    // opening, after its audit insert. A sequence survives transaction rollback.
    await db.exec(`CREATE SEQUENCE qa_open_attempt;
      CREATE FUNCTION qa_interrupt_open() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF nextval('qa_open_attempt')=1 THEN
          PERFORM pg_terminate_backend(pg_backend_pid());
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER qa_open_crash BEFORE UPDATE ON campaigns
        FOR EACH ROW WHEN (OLD.state='scheduled' AND NEW.state='open')
        EXECUTE FUNCTION qa_interrupt_open()`);
  }
  await setClock(lab,at(1));
  if(free){
    await state('open'); // No client refresh. The worker must reconnect and open it once.
    assert.equal(Number((await one('SELECT last_value FROM qa_open_attempt')).last_value),2);
    assert.equal((await one("SELECT count(*)::int AS n FROM audit_events WHERE action='campaign.state' AND changes->>'to'='open'")).n,1);
    await db.exec('DROP TRIGGER qa_open_crash ON campaigns; DROP FUNCTION qa_interrupt_open(); DROP SEQUENCE qa_open_attempt');
  }
  await first.open('/experiences/'+campaign.id);
  await first.has('a[href^="/login?next="]');
  await first.check('document.querySelector(".p2-detail-photo img")?.naturalWidth>0','published photo');
  await first.sweep('published details');
  assert.equal(await first.js("performance.getEntriesByType('resource').some(e=>e.name.endsWith('/api/v1/me'))"),false);
  await first.choose('로그인 후 신청','a');
  await first.login(true);
  if(social){
    await first.open('/experiences');await first.choose(title,'a');
  }
  await first.has('#application-form');
  assert.equal(await first.js('location.pathname'),'/experiences/'+campaign.id);
  await state('open');
  if(!free)await expect('SELECT state FROM sale_rights','consumed');
  console.log('15 · changes, approval, publication, scheduled → open');

  async function fillApplication(person,index){
    if(index){
      await person.open('/experiences');
      await person.choose(title,'a');
    }
    await person.has('#application-form');
    for(const label of ['콘텐츠형','추가 비용 없음','기억에 남는 한 장면','스탬프','광고·협찬 표시','네이버 블로그'])await person.text(label);
    if(!index){
      await person.has('#application-form select:not([name]) option:nth-child(2)');
      assert.equal(await person.value('[name=channelUrl]'),'');
      await person.js(`(()=>{const saved=document.querySelector('#application-form select:not([name])');
        saved.selectedIndex=1;saved.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      await person.has('[name=profileRevision]');
      assert.equal(await person.value('[name=channelUrl]'),'https://blog.naver.com/stampy_paper');
      await person.sweep('application','#application-form form button');
    }else await person.fields({channel:'blog',channelUrl:'https://example.test/channel/'+index},'#application-form');
    await person.fields({message:'소식지를 읽고 싶어요',plan:'한 장면 기록',agree:true},'#application-form');
  }
  const applicants=[first,second,third];
  await Promise.all(applicants.map(fillApplication));
  // Start all three submissions together, after every browser has a valid form.
  await Promise.all(applicants.map(person=>person.choose('신청 제출')));
  const [activity,rejected,withdrawn]=await Promise.all(applicants.map(async person=>{
    await person.choose('내 신청 확인','a');
    await person.text('신청 완료');
    await person.has('.rv-section h1');
    return person.js('location.pathname');
  }));
  assert.equal(new Set([activity,rejected,withdrawn]).size,3);
  await expect("SELECT count(DISTINCT reviewer_id)::int FROM applications WHERE status='applied'",3);
  const applicationId=activity.split('/').at(-1);
  const mine='/reviewer/applications/'+applicationId;
  await first.denied(publicPath+'/applications',409,'DUPLICATE',request);
  await first.denied('/admin/console/inbox',403,'FORBIDDEN');
  await second.denied(mine,404,'NOT_FOUND');
  await second.denied('/me/applications/'+applicationId+'/cancel',404,'NOT_FOUND',{});
  await other.denied('/business/applicants/'+applicationId+'/bookmark',404,'NOT_FOUND',{bookmarked:true});
  await third.choose('신청 취소');
  await expect("SELECT count(*)::int FROM applications WHERE status='cancelled'",1);
  await third.open('/experiences/'+campaign.id);await third.text('이미 신청한 체험단');
  await third.text('신청 2명 / 모집 1명');await third.text('같은 공고에 다시 신청할 수 없어요.');
  await third.denied(publicPath+'/applications',409,'DUPLICATE',request);
  await setClock(lab,at(2));await admin.open(desk);await state('closed');
  await third.denied(publicPath+'/applications',409,'INVALID_STATE',request);
  await setClock(lab,at(3));await move('selecting');
  await other.denied(work+'/candidates',404,'NOT_FOUND',{ids:[applicationId]});
  await brand.open(work+'?tab=applicants');
  await brand.click('.biz-comparison summary');
  await brand.has('.biz-comparison[open] .biz-compare');
  assert.deepEqual(await brand.js(`Array.from(document.querySelectorAll('.biz-compare strong'),e=>e.textContent).sort()`),['종이수집','잉크수집'].sort());
  const cancelledId=withdrawn.split('/').at(-1);
  await brand.denied('/business/applicants/'+cancelledId+'/bookmark',409,'INVALID_STATE',{bookmarked:true});
  await brand.denied(work+'/candidates',404,'NOT_FOUND',{ids:[applicationId,cancelledId]});
  await admin.denied(manage+'/selection',409,'INVALID_STATE',{ids:[cancelledId],status:'selected',reason:'취소 확인'});
  assert.equal((await one('SELECT count(*)::int n FROM business_candidates')).n,0);
  await brand.sweep('applicant comparison');
  await brand.click('.biz-comparison summary');
  await brand.choose('종이수집','summary',true);
  await brand.text('최종 선정 후에 신청 메시지와 제작 계획을 확인할 수 있어요.');
  assert(!await brand.js('!!document.querySelector(`.biz-item a[href*="stampy_paper"]`)'));
  await brand.choose('관심 저장');
  await brand.check(`Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='관심 해제')`,'bookmark');
  await brand.js(`(()=>{const item=Array.from(document.querySelectorAll('details.biz-item')).find(d=>d.textContent.includes('종이수집'));item.open=true;item.querySelector('[name=ids]').click()})()`);
  await brand.choose('선정 후보 제출');await brand.text('후보 제출됨');
  assert.deepEqual(await brand.js(`Array.from(document.querySelectorAll('[form=biz-candidates]'),e=>e.value)`),[rejected.split('/').at(-1)]);
  async function select(name,status){
    const form='form:has([name=ids])';
    await admin.has(form);
    await admin.js(`Array.from(document.querySelectorAll('${form} label')).find(x=>x.textContent.includes('${name}')).querySelector('input').click()`);
    await admin.fields({status,reason:'정원에 따른 검토'},form);
    await admin.choose('선정 상태 저장');
    await expect(`SELECT count(*)::int FROM applications WHERE status='${status}'`,1);
    await admin.open(desk);await admin.text('기준 버전');
  }
  await admin.open(desk);await admin.text('사업자 추천 후보');
  await select('종이수집','selected');
  await admin.denied(manage+'/selection',409,'QUOTA_FULL',{ids:[rejected.split('/').at(-1)],status:'selected',reason:'초과 검수'});
  await expect("SELECT count(*)::int FROM applications WHERE status='selected'",1);
  await select('잉크수집','reserve');
  if(social){await second.logout();await second.login()}
  await second.open(rejected);await second.text('예비 선정');
  await select('잉크수집','excluded');
  await second.open(rejected);await second.text('선정 제외');
  await second.open('/my/notifications');await second.text('이번 모집의 선정 대상에서 제외됐어요.');await second.text('예비로 선정됐어요.');
  await first.open('/my/notifications');await first.text('체험단에 선정됐어요.');
  await first.choose('체험단에 선정됐어요.','a',true);
  await first.text('선정 완료');
  assert.equal(await first.js('location.pathname'),activity);
  await brand.open(work+'?tab=applicants');
  await brand.text('선정 제외');
  await brand.check(`Array.from(document.querySelectorAll('.biz-item summary')).some(x=>x.innerText.includes('종이수집')&&x.innerText.includes('· 선정 '))`,'brand selection');
  await brand.choose('종이수집','summary',true);
  await brand.has('a[href="https://blog.naver.com/stampy_paper"]');
  assert(!await brand.js('document.body.innerText.includes("가상 취미 기록")'));
  async function shareProfile(share){
    await first.open('/my/profile');
    await first.fields({share},'form:has([name=bio])');
    await first.choose('프로필 저장');await first.text('저장했어요.');
    await brand.open(work+'?tab=applicants');
    await brand.choose('종이수집','summary',true);
    await brand.text('콘텐츠 계획 · 한 장면 기록');
    assert.equal(await brand.js('document.body.innerText.includes("가상 취미 기록")'),share);
  }
  await shareProfile(true);await shareProfile(false);
  await setClock(lab,at(4));await move('experiencing');
  await first.open(activity);await first.has('#mission');
  assert(!await first.js('!!document.querySelector("#mission form")'));
  await first.denied('/me/applications/'+applicationId+'/review',409,'INVALID_STATE',{});
  await brand.open(work+'?tab=progress');
  await brand.fields({action:'completed',reason:'콘텐츠 열람 확인'},'article.biz-item');
  await brand.choose('진행 상태 저장');await expect('SELECT state FROM operations','completed');
  console.log('15 · 3 applicants, one cancellation, one selected, one excluded, experience complete');
  await move('reviewing');
  const none=async()=>assert.deepEqual(await one('SELECT (SELECT count(*)::int FROM stamp_ledger) stamps,(SELECT count(*)::int FROM user_stickers) stickers'),{stamps:0,stickers:0});
  const content='https://example.test/entry/';
  for(const v of [1,2]){
    await first.open('/my/notifications');
    await first.choose(v===1?'체험 상태가 변경됐어요.':'리뷰 보완 요청이 도착했어요.','a',true);
    await first.has('#mission form');
    assert.equal(await first.js('location.pathname'),activity);
    if(v===2)await first.text('무상 제공 표기 위치 확인');
    await first.fields({url:content+v,missions:true,experienced:true,disclosed:true,message:'한 장면 기록 '+v},'#mission');
    if(v===1){
      await first.choose('임시저장','#mission button');await first.text('초안을 저장했어요.');
      await second.denied(mine+'/draft',404,'NOT_FOUND',{},'PATCH');
      await second.denied(mine,404,'NOT_FOUND');
      await first.open(activity);await first.has('#mission form');
      assert.equal(await first.value('#mission [name=url]'),content+'1');
      await first.sweep('review','#mission button[value=submit]');
    }
    await first.choose(v===1?'최종 제출':'보완 후 다시 제출');
    await first.text('리뷰 검수 중');await none();
    await expect('SELECT count(*)::int FROM reviewer_review_drafts',0);
    await admin.open('/admin/inbox?kind=review_moderation');
    await admin.text(v+'차 제출');
    await admin.click('.ac-main a[href*="campaign="]');
    await admin.choose('종이수집','summary',true);
    await admin.has('a[href="'+content+v+'"]');
    const decision=v===1?'changes':'approved';
    await admin.fields({decision,experienced:true,mission:true,disclosed:v===2,reason:v===1?'무상 제공 표기 위치 확인':'미션 확인'},'form:has(select[name=decision])');
    await admin.choose('리뷰 검수 저장');
    await expect('SELECT status FROM reviews',decision);
    if(v===1)await none();
  }
  const review=await one('SELECT id FROM reviews');
  const decisionUrl='/admin/reviews/'+review.id+'/decision';
  const approval={decision:'approved',revision:2,experienced:true,mission:true,disclosed:true,reason:'미션 확인'};
  await admin.denied(decisionUrl,409,'INVALID_STATE',{...approval,revision:1});
  if(!free){await admin.open('/admin/orders?id='+sale.id);await admin.text('권리 사용');}
  await admin.open('/admin/audit');await admin.has('.ac-main');
  await admin.open(desk);await move('completed');
  await admin.choose('캠페인 결과 보고서','summary');
  await admin.text('모집 1 · 신청 3(취소 1) · 선정 1 · 체험 완료 1');
  await admin.text('제출 1 · 승인 1 · 완료율 100% · 지급 스탬프 1');
  const reconcile=async()=>{
    if(free)for(const table of ['commerce_quotes','sale_orders','sale_rights','sale_events','coupon_claims','commerce_versions']){
      assert.equal((await one('SELECT count(*)::int AS n FROM '+table)).n,0,table);
    }
    await other.open('/business/campaigns');await other.has('.biz-environment');
    await other.denied(work,404,'NOT_FOUND');
    await other.denied(work+'/content-export',404,'NOT_FOUND');
    await other.denied('/business/reports/'+campaign.id,404,'NOT_FOUND');
    await other.denied('/business/reports/'+campaign.id+'?format=csv',404,'NOT_FOUND');
    await second.open(rejected);await second.text('선정 제외');
    await second.denied(mine,404,'NOT_FOUND');
    await third.open('/my/experiences');await third.text('취소');
    await admin.open(desk);await admin.text('기준 버전');
    // Replay a lost approval response in the operator's browser, including after cold restart.
    assert.deepEqual(await admin.js(`fetch('/api/v1${decisionUrl}',{
      method:'POST',headers:{'Content-Type':'application/json','X-Stampy':'1'},body:JSON.stringify(${JSON.stringify(approval)})
    }).then(async r=>{const {data}=await r.json();return [r.status,data?.revision,data?.status]})`),[200,2,'approved']);
    await admin.choose('캠페인 결과 보고서','summary');
    await admin.text('제출 1 · 승인 1 · 완료율 100% · 지급 스탬프 1');
    await brand.open(work+'?tab=report');
    await brand.text('캠페인 결과 보고서');
    await brand.has('a[href="'+content+'2"]');
    const report=await brand.js(`Object.fromEntries(Array.from(document.querySelectorAll('.biz-values dt'),d=>[d.textContent,d.nextElementSibling.textContent]))`);
    for(const key of ['모집 정원','전체 신청','최종 선정','체험 완료','리뷰 제출','최종 승인'])assert.equal(report[key],key==='전체 신청'?'3':'1',key);
    assert.equal(report['유효 신청 경쟁률'],'2.0:1');
    for(const key of ['신청 취소','지급 스탬프'])assert.equal(report[key],'1');
    assert.equal(report['리뷰 완료율'],'100%');
    assert.equal(report['미션 이행률'],'100%');
    await brand.sweep('report','section.biz-panel:has(.biz-values) button');
    await first.open(activity);await first.text('활동 완료');
    await first.has('a[href="'+content+'2"]');
    await expect(`SELECT count(*)::int FROM stamp_ledger l JOIN user_stickers s USING(review_id,account_id,campaign_id)
      JOIN applications a ON a.reviewer_id=l.account_id AND a.campaign_id=l.campaign_id
      WHERE a.status='selected' AND a.channel_url='https://blog.naver.com/stampy_paper'`,1);
    await first.open('/my/stamps');await first.text('리뷰 미션 승인');
    await first.open('/my/notifications');await first.text('스탬프 1개가 적립됐어요.');await first.text('새로운 스티커를 획득했어요.');
    await first.open('/my/stickerbook');await first.text('전체 수집 1/');
    assert.deepEqual(await one(`SELECT
      (SELECT count(*)::int FROM simulated_pg) pg,(SELECT count(*)::int FROM sale_payments) payments,
      (SELECT COALESCE(sum(total),0)::int FROM sale_orders) revenue,
      (SELECT count(*)::int FROM sale_rights WHERE state='consumed') rights,
      (SELECT count(*)::int FROM review_decisions WHERE decision='approved') decisions,
      (SELECT count(*)::int FROM sale_events WHERE kind='consumed') consumed,
      (SELECT count(*)::int FROM applications) applications,(SELECT count(*)::int FROM applications WHERE status='selected') selected,
      (SELECT count(*)::int FROM reviews WHERE revision=2 AND status='approved') approved,
      (SELECT count(*)::int FROM review_submissions) versions,(SELECT count(*)::int FROM user_stickers) stickers,
      (SELECT sum(amount)::int FROM stamp_ledger) balance,(SELECT count(*)::int FROM stamp_ledger) ledger,
      (SELECT count(*)::int FROM notifications WHERE kind IN ('stamps_awarded','sticker_awarded','review_approved')) alerts`),
      {pg:0,payments:0,revenue:0,rights:free?0:1,decisions:1,consumed:free?0:1,applications:3,selected:1,approved:1,versions:2,stickers:1,balance:1,ledger:1,alerts:3});
  };
  await reconcile();
  console.log('15.5 · review v2, stamps, sticker, notifications and report');
  for(const person of [admin,brand,first])await person.logout();
  const people=[admin,brand,other,first,second,third];
  await Promise.all(people.map(p=>p.park()));
  for(const person of people)assert.deepEqual([...person.errors,...person.exceptions],[]);
  await db.close();db=null;await lab.stop();await lab.start();
  db=postgres(config(lab.env));
  await admin.login();await admin.open('/admin/members');await admin.has('[aria-label="가입 회원 목록"]');
  await brand.login();await brand.has('.biz-environment');await brand.text('다음 날 이어쓰기');
  await brand.open('/account');
  await checkBrandProfile(); // A description meta tag can appear before the account form.
  await state('completed');await expect("SELECT count(*)::int FROM campaigns WHERE state='draft'",social?2:1);
  await first.login();await first.has('.rv-profile');
  await reconcile();
  await Promise.all(people.map(p=>p.park()));
  for(const person of people)assert.deepEqual([...person.errors,...person.exceptions],[]);
  console.log('15.5 · app, worker, DB and GoTrue restarted. MFA, encrypted profile, draft and completion retained');


});
