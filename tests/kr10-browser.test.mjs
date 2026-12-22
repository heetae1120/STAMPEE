import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
import {profile} from './helpers/journey.mjs';
import {fixture} from './helpers/social.mjs';
import {paymentGateway} from '../server/commerce/gateway.mjs';

const dir='.stampy-local/kr10/shots';
const widths=[360,375,390,430,768,1440,1920];
async function inspect(page,screen){
  for(const w of widths){
    await page.resize(w,w<500?844:960);
    await page.js("document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))");
    assert(await page.js('document.documentElement.scrollWidth<=innerWidth'),screen+' '+w);
    assert(await page.js(`[...document.querySelectorAll('.auth-box button,.signup-options a')].filter(e=>e.getClientRects().length).every(e=>{
      const b=e.getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1&&b.height>=39
    })`),screen+' controls '+w);
    if(w<=430)assert(await page.js("![...document.querySelectorAll('.tabbar')].some(e=>getComputedStyle(e).position==='fixed')"),screen+' navigation '+w);
    // Only synthetic forms. No session data, email or account information.
    if(process.env.KR10_CAPTURE==='1'&&[390,1440].includes(w)){
      await mkdir(dir,{recursive:true});
      await page.js("window.scrollTo({top:0,behavior:'instant'})");
      const height=await page.js('Math.max(innerHeight,document.documentElement.scrollHeight)');
      const shot=await page.cdp('Page.captureScreenshot',{format:'webp',quality:90,captureBeyondViewport:true,
        clip:{x:0,y:0,width:w,height,scale:1}});
      await writeFile(dir+'/'+screen+'-'+w+'.webp',Buffer.from(shot.data,'base64'));
    }
  }
  await page.resize(390,844);
}

test('KR10 · 카카오·네이버 × 브랜드·체험단 실제 Chromium 신규 가입, 가입 재개 및 재로그인',async t=>{
 const ctx=await fixture(t);
 ctx.runtime.freeRecruitment=true;
 ctx.runtime.gateway=paymentGateway(ctx.db,ctx.runtime,{PAYMENT_ENABLED:'false',PAYMENT_MODE:'OFF'});
 const page=await profile(t,ctx,'local',390);
 const {open,has,js,click,submit,logout}=page;
 for(const provider of ['kakao','naver'])for(const role of ['business','reviewer']){
   ctx.opts.other=role==='reviewer';
   const capture=provider==='kakao'&&role==='business';
   const home=role==='business'?'/business':'/my',dashboard=role==='business'?'.biz-environment':'.rv-profile';
   const start='[data-provider='+provider+'] button[type=submit]';
   await open('/login');await has(start);
   if(capture)await inspect(page,'login');
   await click(start);await has('.social-pending');
   if(capture){
     await open('/login');await page.choose('가입 이어가기','a',true);await has('.social-pending');
     await inspect(page,'roles');
   }
   await click('.signup-options a[href$='+role+']');
   await has('[name=social]');
   assert.equal(await js('document.querySelector("[name=marketing]").checked'),false);
   if(capture){
     await inspect(page,'consent');
     await click('[data-agree-all]');await click('[name=marketing]');
     assert(!await js('document.querySelector("[data-agree-all]").checked'));
   }
   await submit('signup',{social:true,privacy:true,service:true});
   await has('[data-action=onboard]');
   if(capture)await inspect(page,'brand');
   if(provider==='kakao'&&role==='reviewer')await inspect(page,'reviewer');
   await submit('onboard',role==='business'?{nickname:'테스트 담당자',organization:'종이 공방'}:{nickname:'수집가',region:'서울'});
   await has(dashboard);
   assert.equal(await js('location.pathname'),home);
   await logout();
   await click(start);await has(dashboard);
   assert.equal(await js('location.pathname'),home);
   assert(!await js(`[location.search,location.hash,JSON.stringify(localStorage),JSON.stringify(sessionStorage)]
      .some(x=>/access_token|refresh_token|code_verifier|oauth_flows|stampy_sid|[?&]code=/.test(x))`));
   await logout();
 }
 const rows=await ctx.db.query('SELECT signup_channel,role FROM members WHERE onboarded_at IS NOT NULL');
 assert.equal(new Set(rows.rows.map(r=>r.signup_channel+r.role)).size,4);
 assert.deepEqual([...page.errors,...page.exceptions],[]);
});

test('KR10 · 모바일 취소 후 재시도, 계정 설정에서 재인증과 연결·해제, 남은 수단 로그인',async t=>{
 const ctx=await fixture(t);
 const page=await profile(t,ctx,'local',375);
 const {open,has,click,submit,choose,text,js}=page;
 const start=provider=>'[data-provider='+provider+'] button[type=submit]';
 ctx.opts.denied=true;
 await open('/login');
 await click(start('kakao'));
 await text('인증을 취소했어요');
 ctx.opts.denied=false;
 await click(start('kakao'));
 await has('.social-pending');
 await click('.signup-options a[href$=reviewer]');
 await submit('signup',{social:true,service:true,privacy:true});
 await submit('onboard',{nickname:'종이여행'});
 await has('.rv-profile');
 await open('/account');
 await choose('소셜 계정 연결','summary');
 await text('다른 로그인 수단을 먼저 연결하세요.');
 await choose('카카오로 다시 인증하기');
 await text('본인 확인을 마쳤어요');
 await choose('소셜 계정 연결','summary');
 await has('[data-provider=naver] [name=agreement]');
 assert(await js('document.querySelector("[data-provider=naver] form").checkValidity()===false'));
 await click('[data-provider=naver] [name=agreement]');
 await click(start('naver'));
 await has('[data-provider=naver] a[href="#social-security"]');
 await choose('네이버로 다시 인증하기');
 await text('본인 확인을 마쳤어요');
 await choose('소셜 계정 연결','summary');
 await click('[data-provider=kakao] [name=agreement]');
 await click(start('kakao'));
 await has('[data-action=login]');
 await click(start('naver'));
 await has('.rv-profile');
 await open('/account');
 await text('가입 경로 · 카카오');
 await choose('소셜 계정 연결','summary');
 await text('네이버 · 연결됨');
 await text('카카오 · 연결 안 됨');
 assert.equal((await ctx.db.query('SELECT 1 FROM members')).rowCount,1);
 assert.deepEqual([...page.errors,...page.exceptions],[]);
});
