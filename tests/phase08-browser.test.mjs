import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium, until } from './helpers/chromium.mjs';
import { start, standardCampaign } from './helpers/server.mjs';

// Phase 08: local-build journeys in real Chromium against data made through the real APIs (no demo data).
// Home and /explore read server campaigns, island filters show as chips, the detail page explains the state,
// and the stamp-press feedback appears once per new grant. Needs npm run build:phase02 and STAMPY_CHROME.
test('home, discovery, detail and stamp feedback use server data', async t => {
  const ctx = await start(t);
  const { request, login, at, clock } = ctx;
  await login({ ops: 'operator', rookie: 'rookie', active: 'active', excellent: 'excellent' });
  await standardCampaign(ctx, { title: '브라우저 승인 체험' }); // rookie's review is approved: a real stamp grant
  clock.now = new Date(at(40));
  const dates = { recruit_start: at(40.5), recruit_end: at(40 + 24 * 5), announce_at: at(40 + 24 * 6), experience_start: at(40 + 24 * 7),
    experience_end: at(40 + 24 * 14), review_due: at(40 + 24 * 21) };
  const opened = [];
  for (const [title, category, kind] of [['Phase 08 브라우저 카페', 'cafe', 'visit'], ['Phase 08 브라우저 크림', 'beauty', 'delivery']]) {
    let c = await request('ops', '/manage/campaigns', ctx.draft({ title, category, kind, quota: 4, ...dates,
      delivery: { options: [], method: '택배', expectedAt: dates.experience_start, feePayer: 'brand' } }));
    for (const state of ['pending', 'approved', 'scheduled'])
      c = await request('ops', '/manage/campaigns/' + c.id + '/state', { state, version: c.version, reason: 'Phase 08 브라우저' });
    opened.push(c);
  }
  clock.now = new Date(at(41));

  const { api, cdp, click, evaluate, open, waitFor, widthFits, errors, exceptions } = await chromium(t, null, { origin: ctx.origin });
  const text = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ')?.textContent ?? ""');

  // Home: featured cards are server campaigns (UUID links), never demo slugs; island counts come from the same list.
  await open('/');
  await waitFor('.xgrid .xcard');
  const links = await evaluate('[...document.querySelectorAll(".xgrid .xcard-title a")].map(a => a.getAttribute("href"))');
  assert(links.length >= 2, 'featured server campaigns');
  assert(links.every(href => /\/experiences\/[0-9a-f-]{36}$/.test(href)), 'cards link to server campaign ids: ' + links.join(' '));
  assert((await text('.xgrid')).includes('Phase 08 브라우저 카페'));
  assert(await widthFits());

  await waitFor('.front-card');
  const frontIds = () => evaluate('[...document.querySelectorAll(".front-card")].map(a=>a.pathname.split("/").pop()).sort()');
  assert.deepEqual(await frontIds(), opened.map(c => c.id).sort());
  await click('.front-tabs button:nth-child(2)');
  await until(async () => (await frontIds()).length === 1, 'visit filter');
  assert.deepEqual(await frontIds(), [opened[0].id]);
  await click('.front-tabs button:last-child');
  await until(async () => (await frontIds())[0] === opened[1].id, 'delivery filter');
  await click('.front-card');
  await waitFor('.p2-detail .notice');
  await waitFor('.p2-detail .campaign-calendar');
  await click('.cal-key [aria-label^="체험 기간"]');
  await waitFor('.cal-marks .cal-visit');
  await waitFor('.related [aria-label="연관 캠페인"]');
  assert(await widthFits());
  assert.equal(await evaluate('location.pathname.split("/").pop()'), opened[1].id);

  // Discovery: the food island's comma list reads as one chip with the island name; other categories are excluded.
  await open('/experiences?category=restaurant,cafe,food');
  await waitFor('.p2-chips');
  assert((await text('.p2-chips')).includes('맛있는 마을'));
  await waitFor('.p2-results .xcard');
  const results = await text('.p2-results');
  assert(results.includes('Phase 08 브라우저 카페') && !results.includes('Phase 08 브라우저 크림'), 'island filter applied');

  // Detail: the open campaign explains when recruiting ends.
  await open('/experiences/' + opened[1].id);
  await waitFor('.p2-detail .notice');
  assert.match(await text('.p2-detail .notice'), /모집 중/);

  // Stamp feedback: not on the first visit (history is not celebrated), once after a new grant, never on reload.
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await api('/dev/session', { id: 'rookie' });
  const me = await evaluate('fetch("/api/v1/me").then(r => r.json()).then(j => j.data.id)');
  const key = 'stampy.local.grantSeen.' + me;
  await open('/my');
  await waitFor('.rv-profile');
  await until(() => evaluate('localStorage.getItem(' + JSON.stringify(key) + ') !== null'), 'marker written on first visit');
  assert.equal(await evaluate('document.querySelectorAll(".rv-grant").length'), 0);
  await evaluate('localStorage.setItem(' + JSON.stringify(key) + ', "2000-01-01T00:00:00.000Z")'); // last visit before the grant
  await open('/my');
  await waitFor('.rv-grant');
  assert.match(await text('.rv-grant'), /\+3 스탬프/);
  assert(await widthFits());
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))');
  await until(() => evaluate('!document.querySelector(".rv-grant")'), 'skippable with Escape');
  await open('/my');
  await waitFor('.rv-profile .ui-stats, .rv-workspace .ui-stats');
  assert.equal(await evaluate('document.querySelectorAll(".rv-grant").length'), 0, 'not replayed on reload');

  assert.deepEqual(errors, []);
  assert.deepEqual(exceptions, []);
});
