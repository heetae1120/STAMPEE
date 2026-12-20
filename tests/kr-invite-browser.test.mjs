import test from 'node:test';
import assert from 'node:assert/strict';
import {journey} from '../scripts/journey.mjs';
import {profile} from './helpers/journey.mjs';

test('초대 발급부터 두 유형 가입, 재기동과 계정 간 권한까지',async t=>{
 const lab=await journey({qa:true,owner:true,privateBeta:true});
 t.after(()=>lab.dispose());
 lab.build();await lab.start();
 const [ops,brand,reader]=await Promise.all(['owner','studio','paper'].map(k=>profile(t,lab,k,390)));
 await ops.enroll();
 for(const [role,person,id] of [['business',brand,'studio'],['reviewer',reader,'paper']]){
   await ops.open('/admin/operations');
   await ops.choose('비공개 베타 초대','summary',true);
   await ops.fields({email:id+'@stampy.test',role},'details[open] form');
   await ops.choose('초대 승인 또는 철회');
   await ops.has('[data-invitation]');
   const code=await ops.js('document.querySelector("[data-invitation]").value');
   assert(code.length===32);
   await ops.choose('전달 완료 · 코드 숨기기');
   await person.signup(role==='business',role==='business'?'연습담당':'연습체험',false,code);
   await person.denied('/admin/console/operations',403,'FORBIDDEN');
 }
 for(const p of [brand,reader,ops])await p.park();
 await lab.stop();await lab.start();
 await reader.open('/my');await reader.has('.rv-profile');
 await brand.open('/business');await brand.has('.biz-environment');
 await ops.open('/admin/operations');await ops.text('허용 대기 0건');
 for(const p of [brand,reader,ops]){await p.park();assert.deepEqual([...p.errors,...p.exceptions],[])}
});
