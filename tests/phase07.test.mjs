import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start, standardCampaign } from './helpers/server.mjs';
import { compare, resolvePeriod, bucketLabels } from '../server/analytics/period.mjs';
import { applicationRows, campaignBreakdown, channelBreakdown, funnel, METRICS, rates, summarize, trends } from '../server/analytics/kpi.mjs';
import { qualityReport } from '../server/analytics/quality.mjs';

const count = (report, id) => report.checks.find(c => c.id === id).count;

test('07-A reviewer reward shop runs on the server ledger; unit cost is internal and snapshotted', async t => {
  const ctx = await start(t);
  const { db, request, login, clock } = ctx;
  await login({ ops: 'operator', reward: 'reward-admin', analyst: 'analyst', rookie: 'rookie', campaign: 'campaign-admin' });
  const item = { id: 'tea-voucher', name: '차 교환권', description: '', cost: 3, perAccountLimit: null, active: true, reason: '등록' };
  // Unit cost needs cost.manage; reward managers have it, campaign managers do not even reach reward.manage.
  await request('campaign', '/admin/console/rewards', { ...item, unitCost: 4500 }, 403);
  let saved = await request('reward', '/admin/console/rewards', { ...item, unitCost: 4500 });
  assert.equal(saved.unit_cost, 4500);
  await request('reward', '/admin/console/rewards/tea-voucher/stock', { delta: 3, reason: '입고', idempotencyKey: 'tea-stock-001' });
  // Analysts read the catalog but not internal unit cost.
  const seen = (await request('analyst', '/admin/console/rewards')).items.find(i => i.id === 'tea-voucher');
  assert.equal('unit_cost' in seen, false);
  assert.equal((await request('reward', '/admin/console/rewards')).items.find(i => i.id === 'tea-voucher').unit_cost, 4500);

  await request('reward', '/admin/console/stamps/adjust', { accountId: 'rookie', amount: 10, reason: '테스트 지급', idempotencyKey: 'grant-rookie-07' });
  const shop = await request('rookie', '/reviewer/rewards');
  const before = shop.balance;
  const listed = shop.items.find(i => i.id === 'tea-voucher');
  assert.deepEqual(Object.keys(listed).sort(), ['cost', 'description', 'id', 'name', 'per_account_limit', 'redeemed', 'stock']);
  const first = await request('rookie', '/reviewer/rewards/tea-voucher/redeem', { idempotencyKey: 'tea-redeem-0001', expectedCost: 3 });
  assert.equal('unit_cost' in first, false);
  const again = await request('rookie', '/reviewer/rewards/tea-voucher/redeem', { idempotencyKey: 'tea-redeem-0001', expectedCost: 3 });
  assert.equal(again.id, first.id);
  assert.equal('unit_cost' in again, false);
  assert.equal((await request('rookie', '/reviewer/rewards')).balance, before - 3);

  // A later unit-cost change does not rewrite the past redemption's snapshot.
  saved = await request('reward', '/admin/console/rewards/tea-voucher', { ...item, unitCost: 5000, version: saved.version }, 200, 'PATCH');
  const second = await request('rookie', '/reviewer/rewards/tea-voucher/redeem', { idempotencyKey: 'tea-redeem-0002', expectedCost: 3 });
  const snap = (await db.query('SELECT id,unit_cost FROM reward_redemptions ORDER BY created_at, id')).rows;
  assert.equal(snap.find(r => r.id === first.id).unit_cost, 4500);
  assert.equal(snap.find(r => r.id === second.id).unit_cost, 5000);
  // Saving without unitCost keeps the stored value.
  saved = await request('reward', '/admin/console/rewards/tea-voucher', { ...item, cost: 3, version: saved.version }, 200, 'PATCH');
  assert.equal(saved.unit_cost, 5000);

  clock.now = new Date(clock.now.getTime() + 60000);
  const cancelled = await request('rookie', '/reviewer/redemptions/' + first.id + '/cancel', {});
  assert.equal(cancelled.status, 'cancelled');
  assert.equal('unit_cost' in cancelled, false);
  const decided = await request('reward', '/admin/console/redemptions/' + second.id + '/fulfilled', { reason: '발송 확인' });
  assert.equal(decided.status, 'fulfilled');
  assert.equal((await request('rookie', '/reviewer/rewards')).balance, before - 3);
  const mine = await request('rookie', '/reviewer/redemptions');
  assert.deepEqual(mine.map(r => r.status).sort(), ['cancelled', 'fulfilled']);
  assert(mine.every(r => !('unit_cost' in r)));

  // Ledger and stock stay consistent and nothing is flagged by the integrity checks.
  const report = await qualityReport(db, clock.now);
  for (const id of ['negative_balance', 'redemption_ledger_mismatch', 'stock_mismatch', 'redemption_stock_mismatch'])
    assert.equal(count(report, id), 0, id + ' ' + JSON.stringify(report.checks.find(c => c.id === id).samples));
  // Append-only: a redemption ledger row cannot be edited.
  await assert.rejects(db.query('UPDATE stamp_ledger SET amount=0 WHERE account_id=$1', ['rookie']));
  const c = await request('ops', '/manage/campaigns', ctx.draft());
  await db.query("INSERT INTO campaign_cost_records(campaign_id,organization_id,category,basis,amount,idempotency_key,created_by) VALUES($1,'active-shop','other','estimated',1000,'cost-key-0001','operator')", [c.id]);
  await assert.rejects(db.query('DELETE FROM campaign_cost_records'));
});

test('07-A integrity checks find real inconsistencies without changing them', async t => {
  const ctx = await start(t);
  const { db, clock } = ctx;
  const clean = await qualityReport(db, clock.now);
  for (const c of clean.checks) if (c.severity === 'error') assert.equal(c.count, 0, c.id + ' ' + JSON.stringify(c.samples));
  // Introduce a stock drift directly (simulating a past bug) and confirm it is reported, not repaired.
  await db.query("INSERT INTO reward_items(id,name,description,cost,active,stock) VALUES('drift-item','드리프트','',1,false,5)");
  const report = await qualityReport(db, clock.now);
  assert.equal(count(report, 'stock_mismatch'), 1);
  assert.equal((await db.query("SELECT stock FROM reward_items WHERE id='drift-item'")).rows[0].stock, 5);
});


test('07-B periods are KST, half-open, Monday weeks, with flagged partial periods', () => {
  // 2026-12-08 01:30 KST (Tuesday) = 2026-12-07 16:30 UTC.
  const now = '2026-12-07T16:30:00.000Z';
  const p = preset => resolvePeriod({ period: preset }, now);
  assert.deepEqual([p('today').start, p('today').end], ['2026-12-07T15:00:00.000Z', '2026-12-08T15:00:00.000Z']);
  assert.equal(p('today').partial, true);
  assert.equal(p('yesterday').partial, false);
  assert.equal(p('yesterday').text, '2026-12-07 ~ 2026-12-07');
  assert.equal(p('this_week').start, '2026-12-06T15:00:00.000Z'); // Monday 2026-12-07 00:00 KST
  assert.equal(p('last_week').text, '2026-11-30 ~ 2026-12-06');
  assert.equal(p('7d').text, '2026-12-02 ~ 2026-12-08');
  assert.equal(p('7d').previous.text, '2026-11-25 ~ 2026-12-01');
  assert.equal(p('this_month').text, '2026-12-01 ~ 2026-12-31');
  assert.equal(p('this_month').previous.text, '2026-11-01 ~ 2026-11-30');
  assert.equal(p('last_month').previous.text, '2026-10-01 ~ 2026-10-31');
  assert.equal(p('3m').text, '2026-10-01 ~ 2026-12-31');
  assert.equal(p('all').start, null);
  assert.equal(p('all').previous, null);
  const custom = resolvePeriod({ period: 'custom', from: '2026-02-01', to: '2026-02-28' }, now);
  assert.equal(custom.days, 28);
  assert.equal(custom.end, '2026-02-28T15:00:00.000Z');
  assert.equal(custom.previous.text, '2026-01-04 ~ 2026-01-31');
  assert.throws(() => resolvePeriod({ period: 'custom', from: '2026-02-30', to: '2026-03-01' }, now));
  assert.throws(() => resolvePeriod({ period: 'custom', from: '2026-03-02', to: '2026-03-01' }, now));
  assert.throws(() => resolvePeriod({ period: 'forever' }, now));
  assert.deepEqual(bucketLabels(p('7d'), 'day'), ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']);
  assert.deepEqual(bucketLabels(p('3m'), 'month'), ['2026-10-01', '2026-11-01', '2026-12-01']);
  // Comparisons: no infinite growth from 0, percentage points for rates, null propagates.
  assert.deepEqual(compare(5, 0), { current: 5, previous: 0, delta: 5, pct: null, pp: null });
  assert.deepEqual(compare(6, 4), { current: 6, previous: 4, delta: 2, pct: 50, pp: null });
  assert.deepEqual(compare(60, 45, { rate: true }), { current: 60, previous: 45, delta: 15, pct: null, pp: 15 });
  assert.equal(compare(null, 4).delta, null);
});

test('07-B KPI formulas: hand-computed counts, null for empty denominators, no double counting', () => {
  const now = '2026-06-10T00:00:00.000Z', due = '2026-06-05T00:00:00.000Z', end = '2026-06-01T00:00:00.000Z';
  const row = over => ({ campaign_id: 'c1', channel: 'blog', status: 'selected', created_at: '2026-05-01T00:00:00Z', selected_at: '2026-05-10T00:00:00Z',
    excepted: false, was_selected: false, op_state: 'completed', op_done: '2026-05-20T00:00:00Z', review_status: null, revision: null,
    first_submitted: null, approved_at: null, changes_n: 0, versions: 0, urls: 0, experience_end: end, review_due: due, ...over });
  const rows = [
    row({ review_status: 'approved', revision: 3, first_submitted: '2026-05-21T00:00:00Z', approved_at: '2026-05-30T00:00:00Z', changes_n: 2, versions: 3, urls: 3 }),
    row({ review_status: 'approved', revision: 1, first_submitted: '2026-06-07T00:00:00Z', approved_at: '2026-06-08T00:00:00Z', versions: 1, urls: 1 }), // late
    row({ review_status: 'rejected', revision: 1, first_submitted: '2026-05-22T00:00:00Z', versions: 1 }),
    row({ review_status: 'submitted', revision: 1, first_submitted: '2026-05-23T00:00:00Z', versions: 1, channel: 'instagram' }),
    row({}), // experienced, not submitted, past due
    row({ op_state: 'pending', op_done: null }), // delayed (past experience_end)
    row({ op_state: 'no_show', op_done: null }),
    row({ excepted: true, op_state: 'pending', op_done: null }),
    row({ status: 'excluded', selected_at: null, was_selected: true, op_state: null, op_done: null }),
    row({ status: 'applied', selected_at: null, op_state: null, op_done: null, channel: 'instagram' }),
    row({ status: 'cancelled', selected_at: null, op_state: null, op_done: null }),
  ];
  const { counts, durations } = summarize(rows, 8, now);
  assert.deepEqual({ total: counts.total, valid: counts.valid, cancelled: counts.cancelled, selected: counts.selected, unselected: counts.unselected,
    selection_cancelled: counts.selection_cancelled, excepted: counts.excepted, obligated: counts.obligated, experienced: counts.experienced,
    no_show: counts.no_show, delayed: counts.delayed, submitted: counts.submitted, not_submitted: counts.not_submitted,
    submission_versions: counts.submission_versions, approved: counts.approved, approved_contents: counts.approved_contents,
    pending: counts.pending, rejected: counts.rejected, decided: counts.decided, changes_people: counts.changes_people,
    changes_requests: counts.changes_requests, resubmitted: counts.resubmitted, due_base: counts.due_base, on_time: counts.on_time },
  { total: 11, valid: 10, cancelled: 1, selected: 8, unselected: 2, selection_cancelled: 1, excepted: 1, obligated: 7, experienced: 5,
    no_show: 1, delayed: 1, submitted: 4, not_submitted: 1, submission_versions: 6, approved: 2, approved_contents: 4,
    pending: 1, rejected: 1, decided: 3, changes_people: 1, changes_requests: 2, resubmitted: 1, due_base: 5, on_time: 1 });
  const r = rates(counts);
  assert.equal(r.competition, 10 / 8);
  assert.equal(r.fill_rate, 100);
  assert.equal(r.selection_rate, 80);
  assert.equal(r.experience_rate, 5 / 7 * 100);
  assert.equal(r.submission_rate, 80);
  assert.equal(r.approval_rate, 50);
  assert.equal(r.decided_approval_rate, 2 / 3 * 100);
  assert.equal(r.mission_completion, 2 / 7 * 100);
  assert.equal(r.on_time_rate, 20);
  // Average hours: selection (05-10) → visit (05-20) = 240h for 5 people.
  assert.equal(durations.selectionToExperienceHours, 240);
  // Empty campaign: every rate is null, never 0.
  const empty = rates(summarize([], 0, now).counts);
  for (const m of METRICS) assert.equal(empty[m.id], null, m.id);
  assert.deepEqual(funnel(counts).map(s => s.value), [10, 8, 5, 4, 2]);
  assert.deepEqual(channelBreakdown(rows, now).map(c => [c.channel, c.valid, c.approved]), [['blog', 8, 2], ['instagram', 2, 0]]);
  // Weighted vs simple average across campaigns.
  const two = [...rows, row({ campaign_id: 'c2', review_status: 'approved', revision: 1, first_submitted: '2026-05-21T00:00:00Z', approved_at: '2026-05-22T00:00:00Z', versions: 1, urls: 1 })];
  const b = campaignBreakdown([{ id: 'c1', quota: 8 }, { id: 'c2', quota: 1 }], two, now);
  assert.equal(b.weighted.rates.mission_completion, 3 / 8 * 100);
  assert.equal(b.simple.mission_completion.value, (2 / 7 * 100 + 100) / 2);
  assert.equal(b.simple.mission_completion.campaigns, 2);
});

test('07-B engine over real API records matches the hand-computed scenario', async t => {
  const ctx = await start(t);
  const { db, login, at, clock } = ctx;
  await login({ ops: 'operator', rookie: 'rookie', active: 'active', excellent: 'excellent' });
  const { campaign } = await standardCampaign(ctx);
  clock.now = new Date(at(40));
  const rows = await applicationRows(db, [campaign.id]);
  assert.equal(rows.length, 3);
  assert(!rows.some(r => 'reviewer_id' in r || 'channel_url' in r), 'no reviewer identity in KPI rows');
  const { counts } = summarize(rows, 3, clock.now);
  assert.deepEqual([counts.valid, counts.cancelled, counts.selected, counts.obligated, counts.experienced, counts.delayed, counts.submitted,
    counts.submission_versions, counts.resubmitted, counts.changes_requests, counts.approved, counts.approved_contents, counts.due_base, counts.on_time],
  [2, 1, 2, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1]);
  const r = rates(counts);
  assert.equal(r.competition, 2 / 3);
  assert.equal(r.fill_rate, 2 / 3 * 100);
  assert.equal(r.selection_rate, 100);
  assert.equal(r.experience_rate, 50);
  assert.equal(r.submission_rate, 100);
  assert.equal(r.approval_rate, 100);
  assert.equal(r.mission_completion, 50);
  assert.equal(r.on_time_rate, 100);
  // Event trend: 3 applications, 2 selections, 1 visit, 1 first submission, 1 approval inside the period.
  const period = resolvePeriod({ period: '7d' }, clock.now);
  const tr = trends(rows, period, 'day', bucketLabels(period, 'day'));
  assert.deepEqual(tr.series.map(s => s.points.reduce((n, p) => n + p.value, 0)), [3, 2, 1, 1, 1]);
});

test('07-C business analytics: org-scoped dashboard, detail, comparison, costs and CSV export', async t => {
  const ctx = await start(t);
  const { db, request, raw, login, at, clock } = ctx;
  await login({ ops: 'operator', rookie: 'rookie', active: 'active', excellent: 'excellent', owner: 'active-business', other: 'new-business' });
  const first = await standardCampaign(ctx);
  const second = await standardCampaign(ctx, { title: '=SUM(1,2)' }, 100);
  clock.now = new Date(at(140));
  const id = first.campaign.id, id2 = second.campaign.id;

  // Access: anonymous 401, reviewer 403, admin 403 (admins use the console analytics), other org 404 / empty.
  assert.equal((await raw(null, '/business/analytics')).status, 401);
  assert.equal((await raw('rookie', '/business/analytics')).status, 403);
  assert.equal((await raw('ops', '/business/analytics')).status, 403);
  assert.equal((await raw('other', '/business/analytics/campaigns/' + id)).status, 404);
  assert.equal((await raw('other', '/business/analytics/compare?ids=' + id + ',' + id2)).status, 404);
  assert.equal((await raw('other', '/business/campaigns/' + id + '/costs', { category: 'product', basis: 'actual', amount: 1, idempotencyKey: 'other-cost-01' })).status, 404);
  assert.equal((await raw('other', '/business/analytics/export?dataset=contents&campaign_id=' + id)).status, 404);
  assert.equal((await request('other', '/business/analytics?period=all')).campaigns.length, 0);

  const dash = await request('owner', '/business/analytics?period=all');
  assert.equal(dash.metricVersion, 'kpi-2026.12-v1');
  assert.equal(dash.summary.campaigns, 2);
  // Weighted: both campaigns are identical → same rates as one campaign.
  assert.equal(dash.summary.counts.valid, 4);
  assert.equal(dash.summary.counts.approved, 2);
  assert.equal(dash.summary.rates.mission_completion, 50);
  assert.equal(dash.summary.simple.mission_completion.value, 50);
  assert.equal(dash.summary.simple.mission_completion.campaigns, 2);
  assert.equal('decided_approval_rate' in dash.summary.rates, false, 'admin-only metric is hidden');
  assert.deepEqual(dash.funnel.map(s => s.value), [4, 4, 2, 2, 2]);
  assert.deepEqual(dash.channels.map(c => [c.channel, c.valid, c.approved_contents]), [['blog', 2, 4], ['instagram', 2, 0]]);
  const body = JSON.stringify(dash);
  for (const leak of ['rookie', 'active', 'excellent', 'blog.example.test/rookie', '신규 리뷰어']) assert(!body.includes(leak), 'dashboard leaks ' + leak);
  // Cohort filtering: a period with no recruitment starts has no campaigns and null rates.
  const none = await request('owner', '/business/analytics?period=custom&from=2020-01-01&to=2020-01-31');
  assert.equal(none.summary.campaigns, 0);
  assert.equal(none.summary.rates.fill_rate, null);
  assert.equal((await raw('owner', '/business/analytics?period=forever')).status, 422);
  assert.equal((await raw('owner', '/business/analytics?cohort=bad')).status, 422);

  const detail = await request('owner', '/business/analytics/campaigns/' + id2);
  assert.equal(detail.counts.approved_contents, 2);
  assert.equal(detail.contents.items.length, 2);
  assert(detail.contents.usageNotice.includes('2차'));
  assert.equal(detail.previousCampaign.id, id);
  assert.equal(detail.previousCampaign.comparison.mission_completion.pp, 0);
  assert.equal(detail.costs.perApprovedPerson, null);
  assert(!JSON.stringify(detail).includes('reviewer_id'));
  assert.equal((await request('owner', '/business/analytics/campaigns/' + id)).previousCampaign, null);

  // Self-reported costs: append-only, idempotent, corrections by negative rows.
  const cost = { category: 'product', basis: 'actual', amount: 30000, memo: '제공 메뉴', idempotencyKey: 'cost-key-0001' };
  assert.equal((await request('owner', '/business/campaigns/' + id2 + '/costs', cost)).total, 30000);
  assert.equal((await request('owner', '/business/campaigns/' + id2 + '/costs', cost)).replayed, true);
  await request('owner', '/business/campaigns/' + id2 + '/costs', { ...cost, amount: 1 }, 409);
  await request('owner', '/business/campaigns/' + id2 + '/costs', { ...cost, amount: 0, idempotencyKey: 'cost-key-0002' }, 422);
  await request('owner', '/business/campaigns/' + id2 + '/costs', { category: 'operation', basis: 'estimated', amount: -10000, memo: '정정', idempotencyKey: 'cost-key-0003' });
  const withCost = await request('owner', '/business/analytics/campaigns/' + id2);
  assert.equal(withCost.costs.total, 20000);
  assert.equal(withCost.costs.perApprovedPerson, 20000);
  assert.equal(withCost.costs.perApprovedContent, 10000);
  assert.equal(withCost.costs.hasEstimate, true);
  await assert.rejects(db.query('UPDATE campaign_cost_records SET amount=1'));

  const cmp = await request('owner', '/business/analytics/compare?ids=' + id + ',' + id2);
  assert.equal(cmp.campaigns.length, 2);
  assert.equal(cmp.weighted.approval_rate, 100);
  assert.equal((await raw('owner', '/business/analytics/compare?ids=' + id)).status, 422);

  // CSV: BOM, formula guard, audit and export history.
  const csv = await request('owner', '/business/analytics/export?dataset=campaigns&period=all');
  assert(csv.csv.startsWith('﻿"캠페인"'));
  assert(csv.csv.includes(`"'=SUM(1,2)"`), 'formula is neutralised');
  assert.equal(csv.rows, 2);
  const contents = await request('owner', '/business/analytics/export?dataset=contents&campaign_id=' + id);
  assert.equal(contents.rows, 2);
  const events = (await db.query("SELECT scope,organization_id,dataset FROM analytics_export_events WHERE actor_id='active-business'")).rows;
  assert.deepEqual(events.map(e => e.dataset).sort(), ['campaigns', 'contents']);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM audit_events WHERE action='analytics.export'")).rows[0].n, 2);
  for (let i = 0; i < 28; i++) await request('owner', '/business/analytics/export?dataset=channels&period=all');
  assert.equal((await raw('owner', '/business/analytics/export?dataset=channels&period=all')).status, 429);
});

test('07-D reviewer analytics: own records only, stamp sources, monthly report and CSV', async t => {
  const ctx = await start(t);
  const { request, raw, login, at, clock } = ctx;
  await login({ ops: 'operator', reward: 'reward-admin', rookie: 'rookie', active: 'active', excellent: 'excellent', owner: 'active-business' });
  await standardCampaign(ctx);
  clock.now = new Date(at(40));
  assert.equal((await raw(null, '/reviewer/analytics')).status, 401);
  assert.equal((await raw('owner', '/reviewer/analytics')).status, 403);
  assert.equal((await raw('ops', '/reviewer/analytics')).status, 403);

  await request('reward', '/admin/console/stamps/adjust', { accountId: 'rookie', amount: 10, reason: '테스트 지급', idempotencyKey: 'grant-rookie-07d' });
  await request('reward', '/admin/console/rewards', { id: 'pen', name: '펜', description: '', cost: 4, perAccountLimit: null, active: true, reason: '등록' });
  await request('reward', '/admin/console/rewards/pen/stock', { delta: 5, reason: '입고', idempotencyKey: 'pen-stock-0001' });
  const r1 = await request('rookie', '/reviewer/rewards/pen/redeem', { idempotencyKey: 'pen-redeem-001' });
  await request('rookie', '/reviewer/rewards/pen/redeem', { idempotencyKey: 'pen-redeem-002' });
  await request('rookie', '/reviewer/redemptions/' + r1.id + '/cancel', {});

  const mine = await request('rookie', '/reviewer/analytics?period=all');
  assert.deepEqual(mine.metrics.map(m => m.id), ['selection_rate', 'experience_rate', 'submission_rate', 'on_time_rate']);
  assert.deepEqual(mine.rates, { selection_rate: 100, experience_rate: 100, submission_rate: 100, on_time_rate: 100 });
  assert.equal(mine.counts.approved_contents, 2);
  assert.equal(mine.counts.changes_requests, 1);
  assert.deepEqual(mine.stamps.all, { earn: 3, spend: -8, refund: 4, adjust: 10, legacy_adjust: 0, expire: 0 });
  assert.equal(mine.stamps.balance, 9);
  assert.equal(mine.stickers.total, 1);
  assert.equal(mine.monthly.length, 12);
  const month = mine.monthly.find(m => m.stampsEarned === 3);
  assert.deepEqual([month.applications, month.approvals, month.stampsSpent, month.stampsRefunded, month.stampsAdjusted, month.stickers], [1, 1, 8, 4, 10, 1]);
  const report = await request('rookie', '/reviewer/analytics?period=all&month=' + month.month);
  assert.equal(report.report.approved.length, 1);
  assert.equal(report.report.approved[0].links.length, 2);
  assert.equal((await raw('rookie', '/reviewer/analytics?month=2026-13')).status, 422);
  const body = JSON.stringify(mine);
  for (const leak of ['active', 'excellent', 'organization_id', 'reviewer_id']) assert(!body.includes('"' + leak), 'leaks ' + leak);

  const other = await request('active', '/reviewer/analytics?period=all');
  assert.equal(other.rates.experience_rate, 0);
  assert.equal(other.rates.submission_rate, null);
  assert.equal(other.stamps.balance, 0);
  const excellent = await request('excellent', '/reviewer/analytics?period=all');
  assert.equal(excellent.rates.selection_rate, null, 'cancelled applications are not valid applications');

  const stamps = await request('rookie', '/reviewer/analytics/export?type=stamps');
  assert.equal(stamps.rows, 5);
  assert(stamps.csv.startsWith('﻿"일시"'));
  assert.equal((await request('rookie', '/reviewer/analytics/export?type=contents')).rows, 2);
  assert.equal((await request('rookie', '/reviewer/analytics/export?type=activity')).rows, 12);
  assert.equal((await raw('rookie', '/reviewer/analytics/export?type=all')).status, 422);
});

test('07-E admin analytics center: sections, cost permissions, budgets and quality', async t => {
  const ctx = await start(t);
  const { db, request, raw, login, at, clock } = ctx;
  await login({ ops: 'operator', analyst: 'analyst', reward: 'reward-admin', campaign: 'campaign-admin', content: 'content-admin',
    rookie: 'rookie', active: 'active', excellent: 'excellent', owner: 'active-business' });
  const { campaign } = await standardCampaign(ctx);
  clock.now = new Date(at(40));
  await request('reward', '/admin/console/rewards', { id: 'mug', name: '머그', description: '', cost: 2, perAccountLimit: null, active: true, unitCost: 3000, reason: '등록' });
  await request('reward', '/admin/console/rewards/mug/stock', { delta: 3, reason: '입고', idempotencyKey: 'mug-stock-001' });
  await request('rookie', '/reviewer/rewards/mug/redeem', { idempotencyKey: 'mug-redeem-01' });

  // Access: content-admin has no analytics.read; analyst has no cost.read.
  assert.equal((await raw('content', '/admin/console/analytics')).status, 403);
  assert.equal((await raw('owner', '/admin/console/analytics')).status, 403);
  assert.equal((await raw('analyst', '/admin/console/analytics?section=costs')).status, 403);
  assert.equal((await raw('analyst', '/admin/console/analytics?section=nope')).status, 422);

  const get = (who, section, extra = '') => request(who, '/admin/console/analytics?period=all&section=' + section + extra);
  const g = (await get('analyst', 'growth')).growth;
  assert.deepEqual(g.current, { published: 1, applications: 3, activeReviewers: 3, activeOrganizations: 1 });
  const r = (await get('analyst', 'retention')).retention;
  assert.equal(r.cohorts.reduce((s, c) => s + c.size, 0), 3);
  assert(r.cohorts.every(c => c.after.every(a => a === null || a.returned === 0)));
  const b = (await get('analyst', 'business')).business;
  assert.equal(b.organizations[0].campaigns, 1);
  assert.equal(b.rerun, 0);
  const seg = (await get('analyst', 'segments')).segments;
  assert.equal(seg.byCategory[0].name, 'cafe');
  assert.equal(seg.byCategory[0].rates.mission_completion, 50);
  assert.equal(seg.byRegion[0].name, '서울');
  const c = (await get('analyst', 'content')).content;
  assert.deepEqual([c.approvedReviews, c.approvedUrls, c.firstPassRate, c.averageRevisions], [1, 2, 0, 2]);
  assert.deepEqual(c.decisions, { approved: 1, changes: 1, rejected: 0 });

  const sa = (await get('analyst', 'stamps')).stamps;
  assert.equal(sa.all.earn, 3);
  assert.equal(sa.all.spend, -2);
  assert.equal(sa.outstanding, 1);
  assert.equal('potentialCost' in sa, false, 'analyst sees no internal cost');
  const so = (await get('ops', 'stamps')).stamps;
  assert.equal(so.potentialCost.perStamp, 1500);
  assert.equal(so.potentialCost.estimate, 1500);
  const ra = (await get('analyst', 'rewards')).rewards;
  assert.equal('unitCost' in ra.items[0], false);
  assert.equal((await get('reward', 'rewards')).rewards.items[0].unitCost, 3000);

  // Costs and budgets: cost.manage only, append-only, versioned.
  const month = new Date(clock.now).toISOString().slice(0, 7);
  await request('analyst', '/admin/console/costs', { month, category: 'shipping', payer: 'stampy', basis: 'actual', amount: 5000, idempotencyKey: 'opcost-0001' }, 403);
  const cost = { month, category: 'packaging', payer: 'stampy', basis: 'estimated', amount: 2000, memo: '포장재', idempotencyKey: 'opcost-0002' };
  await request('reward', '/admin/console/costs', cost);
  assert.equal((await request('reward', '/admin/console/costs', cost)).replayed, true);
  await request('reward', '/admin/console/costs', { ...cost, amount: 1 }, 409);
  await request('reward', '/admin/console/costs', { ...cost, month: '2026-13', idempotencyKey: 'opcost-0003' }, 422);
  await request('reward', '/admin/console/budgets/' + month, { amount: 10000, reason: '월 예산', version: 0 }, 200, 'PATCH');
  await request('reward', '/admin/console/budgets/' + month, { amount: 12000, reason: '증액', version: 0 }, 409, 'PATCH');
  await request('reward', '/admin/console/budgets/' + month, { amount: 12000, reason: '증액', version: 1 }, 200, 'PATCH');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM reward_budget_versions')).rows[0].n, 2);
  const costs = (await get('reward', 'costs')).costs;
  const now = costs.monthly.find(m => m.month === month);
  assert.deepEqual([now.budget, now.redemptionCost, now.operational.stampy, now.unattributed, now.actual], [12000, 3000, 2000, 2000, 5000]);
  assert.equal(now.usage, 5000 / 12000 * 100);
  await assert.rejects(db.query('DELETE FROM operational_cost_records'));

  const ops = (await get('analyst', 'operations')).operations;
  // Submissions use the app clock and decisions the DB clock; the test clock runs ahead, so out-of-order pairs are
  // excluded from the average instead of producing negative hours.
  assert.equal(ops.moderation.waiting, 0);
  assert(ops.moderation.averageHours === null || ops.moderation.averageHours >= 0);
  assert.equal(ops.redemptions.waiting, 1);
  const q = (await get('analyst', 'quality')).quality;
  for (const check of q.checks) if (check.severity === 'error') assert.equal(check.count, 0, check.id);

  // No reviewer identity in any section.
  for (const section of ['growth', 'retention', 'business', 'segments', 'content', 'stamps', 'rewards', 'operations']) {
    const body = JSON.stringify(await get('ops', section));
    for (const leak of ['"rookie"', '"excellent"', 'channel_url', 'blog.example.test/rookie']) assert(!body.includes(leak), section + ' leaks ' + leak);
  }
  // Exports: analytics.export holders only; campaign-admin has analytics.read but not export.
  assert.equal((await raw('campaign', '/admin/console/analytics/export?section=growth&period=all')).status, 403);
  const csv = await request('analyst', '/admin/console/analytics/export?section=segments&period=all');
  assert(csv.csv.startsWith('﻿'));
  assert.equal((await request('analyst', '/admin/console/analytics/export?section=rewards&period=all')).csv.includes('교환 원가'), false);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM analytics_export_events WHERE scope='admin'")).rows[0].n, 2);
  assert.equal(campaign.organization_id, 'active-shop');
});

test('07-E data quality findings appear in the work inbox without being repaired', async t => {
  const ctx = await start(t);
  const { db, request, login } = ctx;
  await login({ ops: 'operator', content: 'content-admin' });
  assert.equal((await request('ops', '/admin/console/inbox?kind=data_quality')).items.length, 0);
  await db.query("INSERT INTO reward_items(id,name,description,cost,active,stock) VALUES('drift-item','드리프트','',1,false,5)");
  const items = (await request('ops', '/admin/console/inbox?kind=data_quality')).items;
  assert.deepEqual(items.map(i => [i.target, i.detail]), [['stock_mismatch', '1건']]);
  assert.equal((await db.query("SELECT stock FROM reward_items WHERE id='drift-item'")).rows[0].stock, 5);
  // Without analytics.read the source is not visible at all.
  assert.equal((await ctx.raw('content', '/admin/console/inbox?kind=data_quality')).data.items?.length ?? 0, 0);
});

test('07-F reports: snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit', async t => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { chromePath } = await import('../server/reports/pdf.mjs');
  const ctx = await start(t);
  const { db, request, raw, login, at, clock } = ctx;
  await login({ ops: 'operator', analyst: 'analyst', reward: 'reward-admin', rookie: 'rookie', active: 'active', excellent: 'excellent',
    owner: 'active-business', other: 'new-business' });
  const first = await standardCampaign(ctx);
  const second = await standardCampaign(ctx, { title: '=HYPERLINK("x") <b>두 번째</b>' }, 100);
  clock.now = new Date(at(140));
  const id = first.campaign.id, id2 = second.campaign.id;

  // Recommendations come with the analytics response; with 2 valid applicants the data is "insufficient".
  const detail = await request('owner', '/business/analytics/campaigns/' + id);
  assert.equal(detail.recommendationVersion, 'rec-2026.12-v1');
  assert.deepEqual(detail.recommendations.map(r => r.id), ['partial', 'insufficient']);
  assert(detail.recommendations.every(r => r.evidence.length > 0));

  // Generation rules.
  await request('owner', '/business/report-files', { kind: 'final', campaignIds: [id] }, 422);
  await request('owner', '/business/report-files', { kind: 'comparison', campaignIds: [id] }, 422);
  await request('owner', '/business/report-files', { kind: 'interim', campaignIds: [id, id2] }, 422);
  await request('owner', '/business/report-files', { kind: 'weekly', campaignIds: [id] }, 422);
  await request('other', '/business/report-files', { kind: 'interim', campaignIds: [id] }, 404);
  await request('rookie', '/business/report-files', { kind: 'interim', campaignIds: [id] }, 403);
  await request('ops', '/business/report-files', { kind: 'interim', campaignIds: [id] }, 403);

  const interim = await request('owner', '/business/report-files', { kind: 'interim', campaignIds: [id2] });
  assert.match(interim.id, /^[0-9a-f-]{36}$/);
  assert.equal(interim.metricVersion, 'kpi-2026.12-v1');
  assert.equal(interim.pdfStatus, null);
  const cmp = await request('owner', '/business/report-files', { kind: 'comparison', campaignIds: [id, id2] });
  const period = await request('owner', '/business/report-files', { kind: 'period', period: 'all' });
  assert.deepEqual([...period.campaignIds].sort(), [id, id2].sort());

  // Finish the first campaign, then a final report is allowed.
  const exp = (action, extra = {}) => request('ops', '/manage/applications/' + first.applications.active.id + '/experience', { action, reason: '노쇼 처리', ...extra });
  await exp('scheduled', { scheduledAt: at(12) });
  await exp('no_show');
  let c = (await request('ops', '/manage/campaigns/' + id)).campaign;
  for (const s of ['reviewing', 'completed']) c = await request('ops', '/manage/campaigns/' + id + '/state', { state: s, version: c.version, reason: '완료' });
  const final = await request('owner', '/business/report-files', { kind: 'final', campaignIds: [id] });

  // Snapshot content: aggregate numbers only, frozen at generation time.
  const full = await request('owner', '/business/report-files/' + interim.id);
  const s = full.snapshot;
  assert.equal(s.campaigns[0].counts.approved, 1);
  assert.equal(s.campaigns[0].approvedContents, 2);
  assert.equal(s.organization.length > 0, true);
  const text = JSON.stringify(full);
  for (const leak of ['rookie', 'excellent', 'blog.example.test', 'reviewer_id', 'unit_cost']) assert(!text.includes(leak), 'snapshot leaks ' + leak);
  await request('owner', '/business/campaigns/' + id2 + '/costs', { category: 'product', basis: 'actual', amount: 50000, idempotencyKey: 'rep-cost-001' });
  assert.equal((await request('owner', '/business/report-files/' + interim.id)).snapshot.campaigns[0].costs.total, 0, 'snapshot does not change');
  await assert.rejects(db.query('UPDATE generated_reports SET kind=$1', ['final']));
  const cmpFull = await request('owner', '/business/report-files/' + cmp.id);
  assert.equal(cmpFull.snapshot.comparison.weighted.approval_rate, 100);

  // Isolation: other org gets 404 for every report route; ids are random UUIDs.
  for (const p of ['', '/pdf', '/csv']) assert.equal((await raw('other', '/business/report-files/' + interim.id + p)).status, 404, p);
  assert.equal((await request('other', '/business/report-files')).items.length, 0);
  assert.equal((await raw('rookie', '/business/report-files/' + interim.id)).status, 403);
  assert.equal((await raw(null, '/business/report-files/' + interim.id + '/pdf')).status, 401);
  assert.equal((await raw('owner', '/business/report-files/not-a-uuid')).status, 422);
  const list = await request('owner', '/business/report-files?campaign_id=' + id2);
  assert.deepEqual(list.items.map(r => r.id).sort(), [interim.id, cmp.id, period.id].sort());

  // CSV: long format, BOM, formula guard, download event and audit.
  const csv = await raw('owner', '/business/report-files/' + cmp.id + '/csv');
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-type'), /^text\/csv/);
  assert.match(csv.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''stampee-report-comparison-/);
  assert(csv.text.startsWith('﻿"구분","종류","항목","값","단위","분자","분모"'));
  assert(csv.text.includes(`"캠페인 · =HYPERLINK(""x"") <b>두 번째</b>","rate"`), 'quotes are doubled inside cells');
  assert(csv.text.includes('"비교 · 가중 평균","rate","리뷰 승인율","100","%"'));

  // PDF without a browser: 503, failure recorded, nothing stored as ready.
  const saved = process.env.STAMPY_CHROME;
  process.env.STAMPY_CHROME = '/nonexistent/chromium';
  try {
    const failed = await raw('owner', '/business/report-files/' + final.id + '/pdf');
    assert.equal(failed.status, 503);
    assert.equal(failed.data.code, 'PDF_UNAVAILABLE');
  } finally { if (saved === undefined) delete process.env.STAMPY_CHROME; else process.env.STAMPY_CHROME = saved; }
  assert.deepEqual((await db.query('SELECT status FROM report_renders WHERE report_id=$1', [final.id])).rows.map(r => r.status), ['failed']);

  if (!chromePath()) t.diagnostic('Chromium not found: real PDF rendering not verified in this run');
  else {
    const pdf = await raw('owner', '/business/report-files/' + interim.id + '/pdf');
    assert.equal(pdf.status, 200, pdf.text);
    assert.equal(pdf.headers.get('content-type'), 'application/pdf');
    assert.equal(pdf.bytes.subarray(0, 5).toString(), '%PDF-');
    const dir = mkdtempSync(join(tmpdir(), 'stampy-pdf-test-'));
    const file = join(dir, 'report.pdf');
    writeFileSync(file, pdf.bytes);
    const tool = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8' }); } catch (e) { return e.code === 'ENOENT' ? null : (() => { throw e; })(); } };
    const words = tool('pdftotext', ['-layout', file, '-']);
    if (words === null) t.diagnostic('pdftotext missing: PDF text not verified');
    else {
      for (const expected of ['중간 보고서', '<b>두 번째</b>', '선정자 대비 승인 완료율', '지표 정의', 'kpi-2026.12-v1', '2차 마케팅'])
        assert(words.includes(expected), 'PDF text has ' + expected);
      for (const leak of ['rookie', 'blog.example.test']) assert(!words.includes(leak), 'PDF leaks ' + leak);
    }
    const info = tool('pdfinfo', [file]);
    if (info) assert.match(info, /Page size:\s+595\.\d+ x 841\.\d+ pts \(A4\)/);
    const fonts = tool('pdffonts', [file]);
    if (fonts) assert.match(fonts, /Pretendard\S*\s+.*\byes\b/i, 'Pretendard is embedded');
    // The second download is served from the stored render.
    if (process.env.STAMPY_PDF_SAMPLE) writeFileSync(process.env.STAMPY_PDF_SAMPLE, pdf.bytes);
    const again = await raw('owner', '/business/report-files/' + interim.id + '/pdf');
    assert.equal(again.status, 200);
    assert.equal(Buffer.compare(again.bytes, pdf.bytes), 0);
    assert.deepEqual((await db.query('SELECT status FROM report_renders WHERE report_id=$1', [interim.id])).rows.map(r => r.status), ['ready']);
    // A comparison and a period PDF render too.
    assert.equal((await raw('owner', '/business/report-files/' + cmp.id + '/pdf')).status, 200);
    assert.equal((await raw('owner', '/business/report-files/' + period.id + '/pdf')).status, 200);
  }
  const downloads = (await db.query('SELECT format,count(*)::int AS n FROM report_download_events GROUP BY 1 ORDER BY 1')).rows;
  assert.equal(downloads.find(d => d.format === 'csv').n, 1);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM audit_events WHERE action='report.download'")).rows[0].n,
    downloads.reduce((sum, d) => sum + d.n, 0));
  assert.equal((await db.query("SELECT count(*)::int AS n FROM audit_events WHERE action='report.generate'")).rows[0].n, 4);

  // Admin history: report.read only, metadata only.
  const history = await request('analyst', '/admin/console/reports');
  assert.equal(history.items.length, 4);
  assert(!('snapshot' in history.items[0]));
  await request('reward', '/admin/console/reports', undefined, 403);
  await request('owner', '/admin/console/reports', undefined, 403);
  await request('rookie', '/admin/console/reports', undefined, 403);

  // Rate limits: downloads per actor, generation per organization.
  for (let i = downloads.reduce((sum, d) => sum + d.n, 0); i < 30; i++) await request('owner', '/business/report-files/' + cmp.id + '/csv');
  assert.equal((await raw('owner', '/business/report-files/' + cmp.id + '/csv')).status, 429);
  for (let i = 4; i < 20; i++) await request('owner', '/business/report-files', { kind: 'interim', campaignIds: [id2] });
  assert.equal((await raw('owner', '/business/report-files', { kind: 'interim', campaignIds: [id2] })).status, 429);

  // Clone from a recommendation is still a normal, audited draft the business edits.
  const clone = await request('owner', '/business/campaigns/' + id + '/clone', { title: '재진행', recruit_start: at(200), quota: 2 });
  assert.equal(clone.state, 'draft');
  const log = (await db.query("SELECT campaign_id,target,changes FROM audit_events WHERE action='campaign.clone'")).rows;
  assert.equal(log.length, 1);
  assert.equal(log[0].campaign_id, clone.id);
  assert.equal(log[0].target, id);
});

test('07-G access sweep: every analytics and report route by role and organization', async t => {
  const ctx = await start(t);
  const { request, raw, login, at, clock, db } = ctx;
  await login({ ops: 'operator', analyst: 'analyst', rookie: 'rookie', active: 'active', excellent: 'excellent', owner: 'active-business', other: 'new-business' });
  const { campaign } = await standardCampaign(ctx);
  const second = await standardCampaign(ctx, {}, 100);
  clock.now = new Date(at(140));
  const id = campaign.id, id2 = second.campaign.id;
  const report = await request('owner', '/business/report-files', { kind: 'interim', campaignIds: [id] });
  const cost = n => ({ category: 'other', basis: 'actual', amount: 1000, idempotencyKey: 'sweep-cost-' + n });

  // [method, path, body, owner status, other-organization status]
  const business = [
    ['GET', '/business/analytics?period=all', undefined, 200, 200],
    ['GET', '/business/analytics/compare?ids=' + id + ',' + id2, undefined, 200, 404],
    ['GET', '/business/analytics/export?dataset=campaigns&period=all', undefined, 200, 200],
    ['GET', '/business/analytics/export?dataset=contents&campaign_id=' + id, undefined, 200, 404],
    ['GET', '/business/analytics/campaigns/' + id, undefined, 200, 404],
    ['POST', '/business/campaigns/' + id + '/costs', 'cost', 200, 404],
    ['GET', '/business/report-files', undefined, 200, 200],
    ['POST', '/business/report-files', { kind: 'interim', campaignIds: [id] }, 200, 404],
    ['GET', '/business/report-files/' + report.id, undefined, 200, 404],
    ['GET', '/business/report-files/' + report.id + '/csv', undefined, 200, 404],
    ['GET', '/business/report-files/' + report.id + '/pdf', undefined, null, 404],
  ];
  let n = 0;
  for (const [method, path, body] of business) {
    const b = body === 'cost' ? cost(n++) : body;
    assert.equal((await raw(null, path, b, method)).status, 401, 'anonymous ' + method + ' ' + path);
    assert.equal((await raw('rookie', path, b, method)).status, 403, 'reviewer ' + method + ' ' + path);
    assert.equal((await raw('ops', path, b, method)).status, 403, 'admin ' + method + ' ' + path);
  }
  for (const [method, path, body, own, other] of business) {
    const theirs = await raw('other', path, body === 'cost' ? cost(n++) : body, method);
    assert.equal(theirs.status, other, 'other org ' + method + ' ' + path + ' ' + theirs.text.slice(0, 120));
    if (other === 200 && method === 'GET') {
      const text = theirs.text;
      assert(!text.includes(id) && !text.includes(report.id), 'other org sees nothing of ' + path);
    }
    if (own !== null) assert.equal((await raw('owner', path, body === 'cost' ? cost(n++) : body, method)).status, own, 'owner ' + method + ' ' + path);
  }

  // Reviewer routes: only reviewers, and only their own records.
  for (const path of ['/reviewer/analytics?period=all', '/reviewer/analytics/export?type=activity']) {
    assert.equal((await raw(null, path)).status, 401);
    assert.equal((await raw('owner', path)).status, 403);
    assert.equal((await raw('ops', path)).status, 403);
  }
  const rookie = await request('rookie', '/reviewer/analytics?period=all');
  const active = await request('active', '/reviewer/analytics?period=all');
  const excellent = await request('excellent', '/reviewer/analytics?period=all');
  assert.equal(rookie.counts.approved, 2);
  assert.equal(active.counts.approved, 0);
  assert.equal(excellent.counts.selected, 0);
  for (const [who, data] of [['rookie', rookie], ['active', active], ['excellent', excellent]]) {
    const text = JSON.stringify(data);
    for (const otherId of ['rookie', 'active', 'excellent'].filter(x => x !== who)) assert(!text.includes('"' + otherId + '"'), who + ' sees ' + otherId);
  }
  assert(!JSON.stringify(active).includes('blog.example.test/post'), 'another reviewer\'s content URL is not visible');

  // Admin analytics routes reject non-admins inside the handler as well as at the guard.
  for (const [method, path, body] of [['GET', '/admin/console/analytics?section=growth'], ['GET', '/admin/console/analytics/export?section=growth'],
    ['GET', '/admin/console/reports'], ['POST', '/admin/console/costs', {}], ['PATCH', '/admin/console/budgets/2026-12', {}]]) {
    assert.equal((await raw(null, path, body, method)).status, 401, path);
    for (const who of ['rookie', 'owner']) assert.equal((await raw(who, path, body, method)).status, 403, who + ' ' + path);
  }
  // Analysts read analytics but not internal costs.
  const growth = await request('analyst', '/admin/console/analytics?section=growth');
  assert.equal(growth.canCost, false);
  assert.equal((await raw('analyst', '/admin/console/analytics?section=costs')).status, 403);

  // Nothing above wrote through a denied request.
  assert.equal((await db.query('SELECT count(*)::int AS n FROM campaign_cost_records')).rows[0].n, 1);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM generated_reports')).rows[0].n, 2);
});
