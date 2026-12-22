import assert from 'node:assert/strict';

export async function authorize(page,provider,person,decision='allow'){
  await page.click('[data-provider='+provider+'] [type=submit]');
  await page.has('form[action="/consent"]');
  await page.click('[name=person][value="'+person+'"]');
  await page.click('[name=decision][value='+decision+']');
}
export function socialMember(page,provider,person,id){
  let brand;
  const home=async()=>{
    await page.has(brand?'.biz-environment':'.rv-profile');
    assert.equal(await page.js('location.pathname'),brand?'/business':'/my');
  };
  page.login=async(already=false,blocked=false)=>{
    if(!already)await page.open('/login');
    await authorize(page,provider,person);
    if(blocked)return page.check("location.pathname==='/login'&&location.search==='?social=error'",'suspended');
    await home();
  };
  page.signup=async(business,nickname,full=false)=>{
    brand=business;
    await page.open('/login');
    await authorize(page,provider,person);
    await page.has('.social-pending');
    if(full)await page.sweep('social role','.signup-options a');
    await page.click('.signup-options a[href$='+(business?'business':'reviewer')+']');
    await page.has('[name=social]');
    assert(!await page.js('document.querySelector("[name=marketing]").checked'));
    if(full){
      await page.sweep('social consent','[data-agree-all]');
      await page.click('[data-agree-all]');
      assert(await page.js('document.querySelector("[name=marketing]").checked'));
    }
    await page.submit('signup',{service:true,privacy:true,social:true,marketing:full});
    await page.has('[data-action=onboard]');
    await page.submit('onboard',business?{nickname,organization:'가상조직'+id}:
      {nickname,region:'가상구',interest:'cafe',url:'https://blog.naver.com/stampy_'+id});
    await home();
  };
}

export async function checkSuspension(admin,brand){
  await admin.open('/admin/members');
  await admin.choose('카카오 1명','[aria-label="가입 경로"] a',true);
  await admin.check("location.search.includes('channel=kakao')",'source filter');
  await admin.text('현재 가입 경로 · 카카오');
  const item='li[data-channel=kakao]';
  const change=async(label,next)=>{
    await admin.click(item+' summary');
    await admin.fields({reason:'가입 검증'},item);
    await admin.choose(label,item+' button');
    await admin.text(next);
  };
  await change('모든 기기에서 로그아웃하고 정지','정지 해제');
  await brand.login(false,true);
  await change('정지 해제 후 재로그인 허용','계정 정지');
  await brand.login();
}
