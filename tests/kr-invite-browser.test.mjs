import test from 'node:test';
import assert from 'node:assert/strict';
import {signup} from './helpers/identity.mjs';
import {journey} from '../scripts/journey.mjs';
import {profile} from './helpers/journey.mjs';

test('초대 발급부터 두 유형 가입, 재기동과 계정 간 권한까지',async t=>{
 const lab=await journey({qa:true,owner:true,privateBeta:true});
 t.after(()=>lab.dispose());
 lab.build();await lab.start();
 const [ops,brand,reader,guest]=await Promise.all(['owner','studio','paper','visitor'].map(k=>profile(t,lab,k,390)));
 await ops.enroll();
 await guest.open('/signup');
 await guest.text('비공개 베타는 초대받은 이메일');
 await guest.click('.journey-info summary');
 await guest.text('npm run beta:time -- live');
 assert(!await guest.js('document.body.innerText.includes("journey:time")'));
 const form={...signup('business'),email:'studio@stampy.test'};
 await guest.denied('/auth/signup',403,'BETA_REQUIRED',{...form,email:'visitor@stampy.test'});
 const issue=async(email,role,action='allow')=>{
   await ops.choose('비공개 베타 초대','summary',true);
   await ops.fields({email,role,action},'details[open] form');
   await ops.choose('초대 승인 또는 철회');
   if(action==='revoke')return;
   await ops.has('[data-invitation]');
   assert(!await ops.js('!!document.querySelector("details[open] input[name=email]")'));
   const code=await ops.value('[data-invitation]');
   assert(code.length===32);
   assert(!await ops.js(`[location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)]
     .some(v=>v.includes(document.querySelector('[data-invitation]').value))`));
   return code;
 };
 await ops.open('/admin/operations');
 await ops.text('로컬 실습 전용');
 await ops.text('로컬 수신함 1건');
 await ops.text('가입·인증 1건');
 await ops.choose('오류와 거절 사유 확인','summary');
 await ops.text('요청 거절 1건');
 await ops.sweep('운영 상태','section[aria-label="운영 상태"] summary');
 await ops.choose('베타 정책 초안 검토','a');
 await ops.text('비공개 베타 검토용 초안');
 assert.equal(await ops.js("document.querySelectorAll('[data-template]').length"),3);
 await ops.click('[data-template=privacy] summary');
 await ops.sweep('정책 검토 초안','[data-template=privacy] button');
 await ops.fields({version:'pilot-check',reason:'합성 문안 검토',effective:'2030-01-01'},'[data-template=privacy]');
 await ops.click('[data-template=privacy] button');
 await ops.text('pilot-check · 초안');
 await ops.open('/admin/operations');
 const first=await issue(form.email,form.role);
 await ops.sweep('invitation','.ac-invite button');
 await ops.choose('비공개 베타 초대','summary',true);
 await ops.text('허용 대기 1건');
 assert(!await ops.js('!!document.querySelector("[data-invitation]")'));
 await issue(form.email,form.role,'revoke');
 await ops.text('허용 대기 0건');
 await guest.denied('/auth/signup',403,'BETA_REQUIRED',{...form,code:first});
 for(const [role,person,id] of [['business',brand,'studio'],['reviewer',reader,'paper']]){
   await ops.open('/admin/operations');
   const email=id+'@stampy.test';
   const code=await issue(email,role);
   assert(code!==first);
   await ops.choose('전달 완료 · 코드 숨기기');
   await person.signup(role==='business',role==='business'?'연습담당':'연습체험',false,code);
   await person.denied('/admin/console/policies',403,'FORBIDDEN');
   await person.denied('/admin/console/operations',403,'FORBIDDEN');
   await guest.denied('/auth/signup',403,'BETA_REQUIRED',{...form,email,role,code});
 }
 await brand.open('/business/verification');
 await brand.text('.stampy-local/beta/sample.png');
 await brand.has('input[type=file][name=proof]');
 assert(!await brand.js('document.body.innerText.includes(".stampy-local/journey/")'));
 await brand.sweep('beta verification');
 for(const p of [brand,reader,ops,guest])await p.park();
 await lab.stop();await lab.start();
 await reader.open('/my');await reader.has('.rv-profile');
 await brand.open('/business');await brand.has('.biz-environment');
 await ops.open('/admin/operations');await ops.text('허용 대기 0건');
 for(const p of [brand,reader,ops,guest]){await p.park();assert.deepEqual([...p.errors,...p.exceptions],[])}
});
