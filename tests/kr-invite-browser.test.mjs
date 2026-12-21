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
