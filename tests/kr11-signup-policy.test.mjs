import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './helpers/social.mjs';
import {profile} from './helpers/journey.mjs';

test('소셜 가입 도중 약관 개정 · 기존 동의 차단 후 같은 인증으로 새 문안 확인과 재제출',async t=>{
  const ctx=await fixture(t),{request,db}=ctx;
  await ctx.admin();
  const page=await profile(t,ctx,'reader',375);
  await page.open('/login');
  await page.click('[data-provider=kakao] button[type=submit]');
  await page.has('.social-pending');
  await page.click('.signup-options a[href$=reviewer]');
  await page.has('[name=social]');
  const publish=async version=>{
    const doc={policy:'service',version,title:'가상 회원 약관',body:'개정된 가상 문안 '+version,
      reason:'가입 중 개정 시험',effective:'2020-01-01',impact:'reconsent'};
    for(const [revision,action] of ['draft','approve','publish'].entries())
      await request('ops','/admin/console/policies',{...doc,action,revision});
  };
  await publish('reviewed-v2');
  const required={social:true,privacy:true,service:true};
  await page.submit('signup',{...required,marketing:true});
  await page.has('[data-action=signup] [role=alert]');
  assert.deepEqual(page.errors,['422 /api/v1/auth/signup']);
  assert.equal((await db.query("SELECT 1 FROM members WHERE role='reviewer'")).rowCount,0);
  const retry='[data-action=signup] [data-refresh-policies]';
  assert(await page.js("!!document.querySelector('"+retry+"')"),'최신 약관을 불러올 수 있어야 합니다.');
  await page.click(retry);
  await page.text('가상 회원 약관 · reviewed-v2');
  await page.has('[name=social]');
  assert(!await page.js("!!document.querySelector('[data-action=signup] input:checked')"));
  await page.submit('signup',required);
  await page.has('[data-action=onboard]');
  await page.submit('onboard',{nickname:'수집가',region:'서울'});
  await page.has('.rv-profile');
  const {rows}=await db.query(`SELECT policy,version,accepted FROM consent_events e
    JOIN members m USING(account_id) WHERE m.role='reviewer' ORDER BY policy`);
  assert.deepEqual(rows,[
    {policy:'marketing',version:'test-09b',accepted:false},
    {policy:'privacy',version:'test-09b',accepted:true},
    {policy:'service',version:'reviewed-v2',accepted:true}
  ]);

  // A second amendment can also land while a signed-in member reads the first one.
  await publish('reviewed-v3');
  await page.open('/my');
  await page.text('reviewed-v3 동의');
  await publish('reviewed-v4');
  await page.submit('reconsent',{'consent-service':true});
  await page.click('[data-action=reconsent] [data-refresh-policies]');
  await page.text('reviewed-v4 동의');
  assert(!await page.js("document.querySelector('[name=consent-service]').checked"));
  await page.submit('reconsent',{'consent-service':true});
  await page.has('.rv-profile');
  const versions=await db.query(`SELECT version FROM consent_events e JOIN members m USING(account_id)
    WHERE m.role='reviewer' AND e.policy='service' ORDER BY e.id`);
  assert.deepEqual(versions.rows.map(r=>r.version),['reviewed-v2','reviewed-v4']);
  assert.deepEqual(page.errors,['422 /api/v1/auth/signup','422 /api/v1/auth/reconsent']);
  assert.deepEqual(page.exceptions,[]);
});
