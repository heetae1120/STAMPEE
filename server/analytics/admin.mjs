import { can, requirePermission } from '../admin-permissions.mjs';
import { audit, one } from '../records.mjs';
import { choice, integer, invalid, requireThat, text } from '../validation.mjs';
import { idempotencyKey } from '../rewards.mjs';
import { bucketLabels, bucketUnit, compare, kstDateText, kstMidnight, kstParts, resolvePeriod } from './period.mjs';
import { applicationRows, bucketOf, campaignBreakdown, METRIC_VERSION, METRICS } from './kpi.mjs';
import { LEDGER_SOURCE, SOURCE_LABELS, sumBySource } from './stamps.mjs';
import { QUALITY_CHECKS, qualityReport } from './quality.mjs';
import { inboxSources } from '../admin-inbox.mjs';
import { csvText, fixed, recordExport } from './exports.mjs';

// Admin analytics center. Platform-wide numbers from server records only. Reviewer identities never leave this
// module (cohorts and counts only). Internal operating costs need cost.read. Nothing here changes records: the
// numbers are for review, and any follow-up goes through the existing audited screens.
export const SECTIONS = ['growth', 'retention', 'business', 'segments', 'content', 'stamps', 'rewards', 'costs', 'operations', 'quality'];
const NOTES = {
  common: ['서버 DB 기록만 집계해요. 공개 데모 사이트 활동은 포함되지 않아요.', '분모가 0이면 "계산 불가"로 표시해요.'],
  growth: '가입·방문 추적 기능이 없어 가입자 수, DAU·MAU, 방문자 수, 이탈률은 집계하지 않아요. 개발용 계정은 실제 가입이 아니에요.',
  retention: '첫 신청 월을 기준으로 묶은 리뷰어가 그 뒤 달에 다시 신청한 비율이에요. 아직 지나지 않은 달은 비워 둬요. 비활동만으로 제재하지 않아요.',
  business: '재진행은 같은 조직이 앞선 캠페인의 모집 마감 이후 다시 모집을 시작한 경우예요. 매출·결제 지표는 계산하지 않아요.',
  stamps: '스탬프는 현금이 아니에요. 미사용 스탬프의 잠재 비용은 교환 단가 평균으로 낸 운영 추정치이고 회계상 부채가 아니에요.',
  costs: '리워드 교환 원가는 교환 시점 단가 스냅샷으로 직접 배분해요. 상품이 지정되지 않은 운영 비용은 미배분으로 표시해요. 과거 교환 원가는 소급 변경하지 않아요.',
  operations: '목표 처리 시간이 설정되지 않아 지연·위반 여부는 판정하지 않아요. 수치만으로 담당자나 이용자를 제재하지 않아요.',
};
const hoursBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 3600000;
const avg = list => list.length ? list.reduce((s, v) => s + v, 0) / list.length : null;
const inRange = (t, range) => t && (!range.start || Date.parse(t) >= Date.parse(range.start)) && Date.parse(t) < Date.parse(range.end);
const unitOf = period => bucketUnit(period);

async function growth(tx, period, now) {
  const apps = (await tx.query('SELECT reviewer_id, created_at FROM applications')).rows;
  const camps = (await tx.query('SELECT organization_id, published_at FROM campaigns WHERE published_at IS NOT NULL')).rows;
  const sum = range => range && {
    published: camps.filter(c => inRange(c.published_at, range)).length,
    applications: apps.filter(a => inRange(a.created_at, range)).length,
    activeReviewers: new Set(apps.filter(a => inRange(a.created_at, range)).map(a => a.reviewer_id)).size,
    activeOrganizations: new Set(camps.filter(c => inRange(c.published_at, range)).map(c => c.organization_id)).size,
  };
  const cur = sum(period), prev = sum(period.previous);
  const unit = unitOf(period), first = apps.reduce((m, a) => !m || a.created_at < m ? a.created_at : m, null);
  const labels = bucketLabels(period, unit, first);
  const series = (id, label, list, field) => ({ id, label, points: labels.map(b => ({ bucket: b,
    value: list.filter(x => inRange(x[field], period) && bucketOf(x[field], unit) === b).length })) });
  return { current: cur, previous: prev, comparison: prev && Object.fromEntries(Object.keys(cur).map(k => [k, compare(cur[k], prev[k])])),
    labels: { published: '공개된 캠페인', applications: '신청', activeReviewers: '신청한 리뷰어(중복 제외)', activeOrganizations: '캠페인을 공개한 조직' },
    trends: { unit, series: [series('applications', '신청', apps, 'created_at'), series('published', '캠페인 공개', camps, 'published_at')] },
    note: NOTES.growth };
}

async function retention(tx, now) {
  const apps = (await tx.query('SELECT reviewer_id, created_at FROM applications ORDER BY created_at')).rows;
  const monthOf = t => kstDateText(Date.parse(t)).slice(0, 7);
  const firstMonth = new Map(), active = new Map();
  for (const a of apps) {
    const m = monthOf(a.created_at);
    if (!firstMonth.has(a.reviewer_id)) firstMonth.set(a.reviewer_id, m);
    if (!active.has(m)) active.set(m, new Set());
    active.get(m).add(a.reviewer_id);
  }
  const p = kstParts(Date.parse(now));
  const months = Array.from({ length: 6 }, (_, i) => kstDateText(kstMidnight(p.y, p.m - 5 + i, 1)).slice(0, 7));
  const current = months[5];
  const shift = (m, k) => { const [y, mo] = m.split('-').map(Number); return kstDateText(kstMidnight(y, mo - 1 + k, 1)).slice(0, 7); };
  const cohorts = months.map(month => {
    const members = [...firstMonth].filter(([, m]) => m === month).map(([id]) => id);
    const after = [1, 2, 3].map(k => {
      const target = shift(month, k);
      if (target > current) return null; // not reached yet
      const n = members.filter(id => active.get(target)?.has(id)).length;
      return { month: target, returned: n, rate: members.length ? n / members.length * 100 : null, partial: target === current };
    });
    return { month, size: members.length, after };
  });
  return { cohorts, note: NOTES.retention };
}

async function businessRerun(tx, now) {
  const rows = (await tx.query(`SELECT o.id, o.name, c.recruit_start, c.recruit_end, c.state FROM organizations o
    JOIN campaigns c ON c.organization_id=o.id AND c.published_at IS NOT NULL ORDER BY o.id, c.recruit_start`)).rows;
  const orgs = new Map();
  for (const r of rows) { if (!orgs.has(r.id)) orgs.set(r.id, { id: r.id, name: r.name, campaigns: [] }); orgs.get(r.id).campaigns.push(r); }
  const list = [...orgs.values()].map(o => {
    const c = o.campaigns;
    const rerun = c.some((x, i) => c.slice(0, i).some(prev => Date.parse(x.recruit_start) >= Date.parse(prev.recruit_end)));
    const eligible = c.some(x => Date.parse(x.recruit_end) <= Date.parse(now));
    return { id: o.id, name: o.name, campaigns: c.length, completed: c.filter(x => x.state === 'completed').length, rerun, eligible,
      last: c[c.length - 1].recruit_start };
  });
  const eligible = list.filter(o => o.eligible);
  return { organizations: list, eligible: eligible.length, rerun: eligible.filter(o => o.rerun).length,
    rate: eligible.length ? eligible.filter(o => o.rerun).length / eligible.length * 100 : null, note: NOTES.business };
}

async function segments(tx, period, now) {
  const camps = (await tx.query(`SELECT id, quota, kind, category, COALESCE(NULLIF(details->>'region',''),'미지정') AS region, recruit_start
    FROM campaigns WHERE published_at IS NOT NULL`)).rows.filter(c => inRange(c.recruit_start, period));
  const rows = await applicationRows(tx, camps.map(c => c.id));
  const group = key => {
    const groups = new Map();
    for (const c of camps) { if (!groups.has(c[key])) groups.set(c[key], []); groups.get(c[key]).push(c); }
    return [...groups].map(([name, list]) => {
      const ids = new Set(list.map(c => c.id));
      const b = campaignBreakdown(list, rows.filter(r => ids.has(r.campaign_id)), now);
      return { name, campaigns: list.length, quota: b.weighted.counts.quota, valid: b.weighted.counts.valid, approved: b.weighted.counts.approved,
        rates: b.weighted.rates };
    }).sort((a, b) => b.campaigns - a.campaigns || String(a.name).localeCompare(String(b.name)));
  };
  return { campaigns: camps.length, byCategory: group('category'), byRegion: group('region'), byKind: group('kind'),
    note: '모집 시작이 기간 안인 캠페인 기준이에요. 가중 평균으로 계산해요.' };
}

async function content(tx, period) {
  const rows = (await tx.query(`SELECT a.channel, r.revision, s.content,
      (SELECT max(d.created_at) FROM review_decisions d WHERE d.review_id=r.id AND d.decision='approved') AS approved_at,
      s1.submitted_at AS first_submitted
    FROM reviews r JOIN applications a ON a.id=r.application_id JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
    LEFT JOIN review_submissions s1 ON s1.review_id=r.id AND s1.revision=1
    WHERE r.status='approved'`)).rows.filter(r => inRange(r.approved_at, period));
  const decisions = (await tx.query(`SELECT decision, count(*)::int AS n FROM review_decisions
    WHERE ($1::timestamptz IS NULL OR created_at >= $1) AND created_at < $2 GROUP BY decision`, [period.start, period.end])).rows;
  const decided = k => decisions.find(d => d.decision === k)?.n || 0;
  const channels = new Map();
  for (const r of rows) {
    const c = channels.get(r.channel) || { channel: r.channel, reviews: 0, urls: 0 };
    c.reviews++; c.urls += 1 + (r.content.additional?.length || 0);
    channels.set(r.channel, c);
  }
  const firstPass = rows.filter(r => r.revision === 1).length;
  const waits = rows.filter(r => r.first_submitted && Date.parse(r.approved_at) >= Date.parse(r.first_submitted)).map(r => hoursBetween(r.first_submitted, r.approved_at));
  return { approvedReviews: rows.length, approvedUrls: [...channels.values()].reduce((s, c) => s + c.urls, 0),
    byChannel: [...channels.values()].sort((a, b) => b.urls - a.urls),
    decisions: { approved: decided('approved'), changes: decided('changes'), rejected: decided('rejected') },
    firstPassRate: rows.length ? firstPass / rows.length * 100 : null, averageRevisions: rows.length ? rows.reduce((s, r) => s + r.revision, 0) / rows.length : null,
    submissionToApprovalHours: avg(waits),
    note: '기간 안에 승인된 리뷰 기준이에요. 한 리뷰의 재제출은 1건으로, URL은 따로 세요. 조회 수는 수집하지 않아요.' };
}

async function averageUnitCostPerStamp(tx) {
  const r = await one(tx, `SELECT sum(unit_cost)::float8 AS cost, sum(cost)::float8 AS stamps, count(*)::int AS n FROM reward_redemptions
    WHERE unit_cost IS NOT NULL AND status IN ('requested','fulfilled')`);
  return r.n ? { value: r.cost / r.stamps, redemptions: r.n } : { value: null, redemptions: 0 };
}
async function stamps(tx, actor, period, now) {
  const ledger = (await tx.query(`SELECT l.amount, l.created_at, ${LEDGER_SOURCE} AS source FROM stamp_ledger l`)).rows;
  const outstanding = ledger.reduce((s, l) => s + l.amount, 0);
  const holders = (await one(tx, 'SELECT count(*)::int AS n FROM (SELECT account_id FROM stamp_ledger GROUP BY 1 HAVING sum(amount)>0) x')).n;
  const p = kstParts(Date.parse(now));
  const months = Array.from({ length: 12 }, (_, i) => kstDateText(kstMidnight(p.y, p.m - 11 + i, 1)).slice(0, 7));
  const monthly = months.map(month => ({ month, ...sumBySource(ledger.filter(l => kstDateText(Date.parse(l.created_at)).slice(0, 7) === month)) }));
  const out = { period: sumBySource(ledger.filter(l => inRange(l.created_at, period))),
    previous: period.previous ? sumBySource(ledger.filter(l => inRange(l.created_at, period.previous))) : null,
    all: sumBySource(ledger), outstanding, holders, monthly, labels: SOURCE_LABELS, note: NOTES.stamps };
  if (can(actor, 'cost.read')) {
    const unit = await averageUnitCostPerStamp(tx);
    out.potentialCost = { perStamp: unit.value, basedOn: unit.redemptions, estimate: unit.value == null ? null : outstanding * unit.value,
      label: '미사용 스탬프 잠재 비용(운영 추정치)' };
  }
  return out;
}

async function rewards(tx, actor, period) {
  const reds = (await tx.query(`SELECT item_id, item_name, cost, status, unit_cost, created_at, updated_at FROM reward_redemptions`)).rows
    .filter(r => inRange(r.created_at, period));
  const items = new Map();
  for (const r of reds) {
    const i = items.get(r.item_id) || { id: r.item_id, name: r.item_name, requested: 0, fulfilled: 0, cancelled: 0, rejected: 0, stamps: 0, unitCost: 0, missingCost: 0 };
    i[r.status]++;
    if (['requested', 'fulfilled'].includes(r.status)) { i.stamps += r.cost; if (r.unit_cost == null) i.missingCost++; else i.unitCost += r.unit_cost; }
    items.set(r.item_id, i);
  }
  const stock = (await tx.query('SELECT id, name, stock, active FROM reward_items ORDER BY id')).rows;
  const pending = await one(tx, `SELECT count(*)::int AS n, min(created_at) AS oldest FROM reward_redemptions WHERE status='requested'`);
  const fulfil = reds.filter(r => r.status === 'fulfilled').map(r => hoursBetween(r.created_at, r.updated_at));
  const showCost = can(actor, 'cost.read');
  return { items: [...items.values()].map(i => showCost ? i : (({ unitCost, missingCost, ...rest }) => rest)(i)), stock, pending: pending.n, oldestPending: pending.oldest,
    fulfilmentHours: avg(fulfil), totals: { requests: reds.length, fulfilled: reds.filter(r => r.status === 'fulfilled').length,
      cancelled: reds.filter(r => r.status === 'cancelled').length, rejected: reds.filter(r => r.status === 'rejected').length } };
}

const monthStart = text => {
  const m = typeof text === 'string' && /^(\d{4})-(\d{2})$/.exec(text);
  if (!m || +m[2] < 1 || +m[2] > 12) invalid('month', 'YYYY-MM 형식으로 입력해 주세요.');
  return text + '-01';
};
async function costs(tx, actor, period, now) {
  requirePermission(actor, 'cost.read');
  const records = (await tx.query(`SELECT id, to_char(month,'YYYY-MM') AS month, category, payer, basis, amount::float8 AS amount, reward_item_id, memo, created_by, created_at
    FROM operational_cost_records ORDER BY month DESC, created_at DESC LIMIT 500`)).rows;
  const budgets = (await tx.query(`SELECT to_char(month,'YYYY-MM') AS month, amount::float8 AS amount, version, updated_by, updated_at FROM reward_budgets ORDER BY month DESC`)).rows;
  const reds = (await tx.query(`SELECT to_char(created_at AT TIME ZONE 'Asia/Seoul','YYYY-MM') AS month, unit_cost, status FROM reward_redemptions
    WHERE status IN ('requested','fulfilled')`)).rows;
  const p = kstParts(Date.parse(now));
  const months = Array.from({ length: 6 }, (_, i) => kstDateText(kstMidnight(p.y, p.m - 5 + i, 1)).slice(0, 7));
  const monthly = months.map(month => {
    const r = records.filter(x => x.month === month), red = reds.filter(x => x.month === month);
    const stampy = r.filter(x => x.payer === 'stampy').reduce((s, x) => s + x.amount, 0);
    const redemptionCost = red.reduce((s, x) => s + (x.unit_cost ?? 0), 0);
    const budget = budgets.find(b => b.month === month)?.amount ?? null;
    const actual = stampy + redemptionCost;
    return { month, budget, redemptionCost, redemptionsWithoutCost: red.filter(x => x.unit_cost == null).length,
      operational: { stampy, brand: r.filter(x => x.payer === 'brand').reduce((s, x) => s + x.amount, 0), partner: r.filter(x => x.payer === 'partner').reduce((s, x) => s + x.amount, 0) },
      unattributed: r.filter(x => !x.reward_item_id && x.payer === 'stampy').reduce((s, x) => s + x.amount, 0),
      estimated: r.filter(x => x.basis === 'estimated').reduce((s, x) => s + x.amount, 0),
      actual, usage: budget ? actual / budget * 100 : null, partial: month === months[5] };
  });
  return { monthly, records, budgets, note: NOTES.costs };
}

async function operations(tx, now) {
  const reviews = (await tx.query(`SELECT s.review_id, s.revision, s.submitted_at,
      (SELECT d.created_at FROM review_decisions d WHERE d.review_id=s.review_id AND d.revision=s.revision) AS decided_at
    FROM review_submissions s`)).rows;
  const decided = reviews.filter(r => r.decided_at && Date.parse(r.decided_at) >= Date.parse(r.submitted_at)).map(r => hoursBetween(r.submitted_at, r.decided_at));
  const waiting = reviews.filter(r => !r.decided_at);
  const cases = await one(tx, `SELECT count(*) FILTER (WHERE state NOT IN ('answered','resolved'))::int AS open, min(created_at) FILTER (WHERE state NOT IN ('answered','resolved')) AS oldest FROM reviewer_cases`);
  const inquiries = await one(tx, `SELECT count(*) FILTER (WHERE state NOT IN ('answered','closed'))::int AS open FROM business_inquiries`);
  const disputes = await one(tx, `SELECT count(*) FILTER (WHERE state IN ('open','investigating'))::int AS open,
    avg(extract(epoch FROM resolved_at-created_at)/3600) FILTER (WHERE resolved_at IS NOT NULL)::float8 AS hours FROM disputes`);
  const selection = (await tx.query(`SELECT c.recruit_end, min(e.created_at) AS first FROM campaigns c JOIN audit_events e ON e.campaign_id=c.id
    AND e.action='application.decision' GROUP BY c.id`)).rows.filter(r => Date.parse(r.first) >= Date.parse(r.recruit_end)).map(r => hoursBetween(r.recruit_end, r.first));
  const redemptions = await one(tx, `SELECT count(*)::int AS n, min(created_at) AS oldest FROM reward_redemptions WHERE status='requested'`);
  return { moderation: { decisions: decided.length, averageHours: avg(decided), waiting: waiting.length,
      oldestWaitingHours: waiting.length ? waiting.reduce((m, r) => Math.max(m, hoursBetween(r.submitted_at, now)), -Infinity) : null },
    selection: { campaigns: selection.length, averageHoursAfterRecruitEnd: avg(selection) },
    support: { openReviewerCases: cases.open, oldestCaseHours: cases.oldest ? hoursBetween(cases.oldest, now) : null, openBusinessInquiries: inquiries.open },
    disputes: { open: disputes.open, averageResolutionHours: disputes.hours },
    redemptions: { waiting: redemptions.n, oldestHours: redemptions.oldest ? hoursBetween(redemptions.oldest, now) : null },
    note: NOTES.operations };
}

export async function adminAnalytics(tx, actor, query, now) {
  requirePermission(actor, 'analytics.read');
  const section = choice(query.get('section') || 'growth', 'section', SECTIONS);
  const period = resolvePeriod(query, now);
  const base = { section, metricVersion: METRIC_VERSION, dataAsOf: now, period, notes: NOTES.common, canCost: can(actor, 'cost.read'),
    canExport: can(actor, 'analytics.export') };
  switch (section) {
    case 'growth': return { ...base, growth: await growth(tx, period, now) };
    case 'retention': return { ...base, retention: await retention(tx, now) };
    case 'business': return { ...base, business: await businessRerun(tx, now) };
    case 'segments': return { ...base, metrics: METRICS, segments: await segments(tx, period, now) };
    case 'content': return { ...base, content: await content(tx, period) };
    case 'stamps': return { ...base, stamps: await stamps(tx, actor, period, now) };
    case 'rewards': return { ...base, rewards: await rewards(tx, actor, period) };
    case 'costs': return { ...base, costs: await costs(tx, actor, period, now) };
    case 'operations': return { ...base, operations: await operations(tx, now) };
    case 'quality': return { ...base, quality: await qualityReport(tx, now) };
  }
}

// CSV of the main table of a section.
export async function adminAnalyticsExport(tx, actor, query, now) {
  requirePermission(actor, 'analytics.export');
  const d = await adminAnalytics(tx, actor, query, now);
  let header, rows;
  switch (d.section) {
    case 'growth': header = ['구분', '현재', '이전', '차이']; rows = Object.entries(d.growth.labels).map(([k, l]) => [l, d.growth.current[k], d.growth.previous?.[k], d.growth.comparison?.[k]?.delta]); break;
    case 'retention': header = ['첫 신청 월', '인원', '+1개월(%)', '+2개월(%)', '+3개월(%)'];
      rows = d.retention.cohorts.map(c => [c.month, c.size, ...c.after.map(a => a ? fixed(a.rate) : '')]); break;
    case 'business': header = ['조직', '공개 캠페인', '완료 캠페인', '재진행', '최근 모집 시작'];
      rows = d.business.organizations.map(o => [o.name, o.campaigns, o.completed, o.rerun ? '예' : '아니오', new Date(o.last).toISOString()]); break;
    case 'segments': header = ['구분', '값', '캠페인', '모집 목표', '유효 신청', '승인 완료', ...METRICS.map(m => m.name)];
      rows = [['카테고리', d.segments.byCategory], ['지역', d.segments.byRegion], ['유형', d.segments.byKind]].flatMap(([k, list]) =>
        list.map(g => [k, g.name, g.campaigns, g.quota, g.valid, g.approved, ...METRICS.map(m => fixed(g.rates[m.id], m.unit === 'percent' ? 1 : 2))])); break;
    case 'content': header = ['채널', '승인 리뷰', '승인 URL']; rows = d.content.byChannel.map(c => [c.channel, c.reviews, c.urls]); break;
    case 'stamps': header = ['월', ...Object.keys(d.stamps.all).map(k => SOURCE_LABELS[k])]; rows = d.stamps.monthly.map(m => [m.month, ...Object.keys(d.stamps.all).map(k => m[k])]); break;
    case 'rewards': header = ['상품', '요청', '지급', '취소', '반려', '사용 스탬프', ...(d.canCost ? ['교환 원가 합계', '단가 미등록'] : [])];
      rows = d.rewards.items.map(i => [i.name, i.requested, i.fulfilled, i.cancelled, i.rejected, i.stamps, ...(d.canCost ? [i.unitCost, i.missingCost] : [])]); break;
    case 'costs': header = ['월', '예산', '리워드 교환 원가', 'STAMPEE 운영 비용', '미배분', '추정 금액', '합계', '예산 사용률(%)'];
      rows = d.costs.monthly.map(m => [m.month, m.budget, m.redemptionCost, m.operational.stampy, m.unattributed, m.estimated, m.actual, fixed(m.usage)]); break;
    case 'operations': header = ['항목', '값'];
      rows = [['검수 평균(시간)', fixed(d.operations.moderation.averageHours)], ['검수 대기', d.operations.moderation.waiting], ['미답변 리뷰어 문의', d.operations.support.openReviewerCases],
        ['미답변 사업자 문의', d.operations.support.openBusinessInquiries], ['진행 중 분쟁', d.operations.disputes.open], ['지급 대기 교환', d.operations.redemptions.waiting]]; break;
    case 'quality': header = ['점검', '심각도', '건수', '예시 ID']; rows = d.quality.checks.map(c => [c.label, c.severity, c.count, c.samples.slice(0, 5).map(s => s.id).join(' ')]); break;
  }
  await recordExport(tx, actor, 'admin', null, d.section, { section: d.section, period: d.period.preset, from: query.get('from'), to: query.get('to') }, rows.length);
  return { filename: 'stampee-admin-' + d.section + '.csv', csv: csvText(header, rows), rows: rows.length };
}

// Internal operating cost record. Append-only; corrections are negative rows.
export async function addOperationalCost(tx, actor, b) {
  requirePermission(actor, 'cost.manage');
  const key = idempotencyKey(b.idempotencyKey);
  const month = monthStart(b.month);
  const category = choice(b.category, 'category', ['product', 'shipping', 'packaging', 'other']);
  const payer = choice(b.payer, 'payer', ['stampy', 'brand', 'partner']);
  const basis = choice(b.basis, 'basis', ['estimated', 'actual']);
  const amount = integer(b.amount, 'amount', -1000000000, 1000000000);
  if (amount === 0) invalid('amount', '0원은 등록할 수 없어요.');
  const item = b.rewardItemId ? (await one(tx, 'SELECT id FROM reward_items WHERE id=$1', [text(b.rewardItemId, 'rewardItemId', 60)])).id : null;
  const memo = text(b.memo ?? '', 'memo', 300, false);
  const replay = (await tx.query('SELECT * FROM operational_cost_records WHERE idempotency_key=$1', [key])).rows[0];
  if (replay) {
    requireThat(Number(replay.amount) === amount && replay.category === category && replay.payer === payer, '같은 요청 키로 다른 비용을 등록할 수 없어요.', 409, 'IDEMPOTENCY_MISMATCH');
    return { id: replay.id, replayed: true };
  }
  const row = await one(tx, `INSERT INTO operational_cost_records(month,category,payer,basis,amount,reward_item_id,memo,idempotency_key,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [month, category, payer, basis, amount, item, memo, key, actor.id]);
  await audit(tx, actor.id, null, 'cost.record', row.id, memo || '운영 비용 등록', { month: b.month, category, payer, basis, amount, rewardItemId: item });
  return { id: row.id };
}
// Monthly reward budget. Every change keeps a version row and needs the version the editor saw.
export async function setBudget(tx, actor, monthText, b) {
  requirePermission(actor, 'cost.manage');
  const month = monthStart(monthText);
  const amount = integer(b.amount, 'amount', 0, 1000000000);
  const reason = text(b.reason, 'reason', 300);
  const old = (await tx.query('SELECT * FROM reward_budgets WHERE month=$1 FOR UPDATE', [month])).rows[0];
  requireThat((old?.version ?? 0) === (b.version ?? 0), '다른 담당자가 먼저 수정했어요. 새로고침해 주세요.', 409, 'VERSION_CONFLICT');
  const row = old
    ? await one(tx, 'UPDATE reward_budgets SET amount=$2, version=version+1, updated_by=$3, updated_at=now() WHERE month=$1 RETURNING *', [month, amount, actor.id])
    : await one(tx, 'INSERT INTO reward_budgets(month,amount,updated_by) VALUES($1,$2,$3) RETURNING *', [month, amount, actor.id]);
  await tx.query('INSERT INTO reward_budget_versions(month,version,amount,reason,actor_id) VALUES($1,$2,$3,$4,$5)', [month, row.version, amount, reason, actor.id]);
  await audit(tx, actor.id, null, 'cost.budget', monthText, reason, { from: old ? Number(old.amount) : null, to: amount, version: row.version });
  return { month: monthText, amount: Number(row.amount), version: row.version };
}

// Work inbox: one item per error-level data quality check that currently has findings. The item only points to
// the quality section; nothing is repaired automatically.
if (!inboxSources.some(s => s.kind === 'data_quality')) inboxSources.push({ kind: 'data_quality', permission: 'analytics.read', label: '데이터 정합성',
  sql: QUALITY_CHECKS.filter(c => c.severity === 'error').map(c => `SELECT '${c.id}' AS target, '${c.label}' AS title, count(*)||'건' AS detail,
    NULL::timestamptz AS since, '/admin/analytics?section=quality' AS link FROM (${c.sql}) q HAVING count(*)>0`).join('\nUNION ALL\n') });

export function registerAdminAnalyticsRoutes(admin) {
  admin('GET', /^\/admin\/console\/analytics$/, 'analytics.read', ({ tx, actor, query, now }) => adminAnalytics(tx, actor, query, now));
  admin('GET', /^\/admin\/console\/analytics\/export$/, 'analytics.export', ({ tx, actor, query, now }) => adminAnalyticsExport(tx, actor, query, now));
  admin('POST', /^\/admin\/console\/costs$/, 'cost.manage', ({ tx, actor, b }) => addOperationalCost(tx, actor, b));
  admin('PATCH', /^\/admin\/console\/budgets\/([^/]+)$/, 'cost.manage', ({ tx, actor, m, b }) => setBudget(tx, actor, m[1], b));
}
