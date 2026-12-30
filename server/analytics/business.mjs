import { business } from '../business-org.mjs';
import { audit, one } from '../records.mjs';
import { choice, integer, invalid, requireThat, text, uuid } from '../validation.mjs';
import { idempotencyKey } from '../rewards.mjs';
import { bucketLabels, bucketUnit, kstDay, resolvePeriod } from './period.mjs';
import { applicationRows, campaignBreakdown, channelBreakdown, compareCounts, compareRates, eventCounts, funnel, METRIC_VERSION, METRICS,
  metricsFor, trends } from './kpi.mjs';
import { csvText, fixed, queryParams, recordExport } from './exports.mjs';
import { recommend, RECOMMENDATION_VERSION } from '../reports/recommend.mjs';

// Business campaign analytics. Every query is scoped to the caller's organization; a campaign of another
// organization answers 404 so ids cannot be probed. Reviewer identity, contact data, internal operator notes and
// other organizations' campaign history are never part of these responses.

const CAMPAIGN_FIELDS = `c.id,c.title,c.state,c.kind,c.category,c.quota,c.brand_id,c.venue_id,c.channels,c.details->>'brand' AS brand,
  c.details->>'venue' AS venue,c.details->>'region' AS region,c.recruit_start,c.recruit_end,c.experience_end,c.review_due,c.published_at,c.created_at`;
export const businessMetrics = () => METRICS.filter(m => m.visibility.includes('business'));
const visibleRates = rates => Object.fromEntries(businessMetrics().map(m => [m.id, rates[m.id]]));
const NOTES = [
  '서버에 기록된 신청·선정·체험·리뷰 기록만 집계해요. 데모 사이트 활동과 SNS 조회 수는 포함하지 않아요.',
  '분모가 0이면 "계산 불가"로 표시해요. 비율은 표시할 때만 반올림해요.',
  '승인은 체험 사실·필수 미션·제공 표기를 확인했다는 뜻이에요. 긍정적인 내용이나 평점은 성과 기준이 아니에요.',
];

async function orgCampaigns(tx, org, where = '', params = []) {
  return (await tx.query(`SELECT ${CAMPAIGN_FIELDS} FROM campaigns c
    WHERE c.organization_id=$1 AND c.published_at IS NOT NULL ${where} ORDER BY c.recruit_start DESC, c.id`, [org, ...params])).rows;
}
async function ownCampaign(tx, org, id) {
  return one(tx, `SELECT ${CAMPAIGN_FIELDS} FROM campaigns c WHERE c.id=$1 AND c.organization_id=$2`, [uuid(id), org]);
}
function filterCampaigns(list, query) {
  const kind = query.get('kind'), category = query.get('category'), brand = query.get('brand_id'), venue = query.get('venue_id');
  if (kind) choice(kind, 'kind', ['visit', 'delivery', 'editorial']);
  return list.filter(c => (!kind || c.kind === kind) && (!category || c.category === category)
    && (!brand || c.brand_id === brand) && (!venue || c.venue_id === venue));
}
// Cohort: which campaigns a period's rates describe. recruit = recruitment started in the period, ended = review
// deadline fell in the period.
function inCohort(list, cohort, range) {
  if (!range || !range.start) return list;
  const s = Date.parse(range.start), e = Date.parse(range.end);
  const key = cohort === 'ended' ? 'review_due' : 'recruit_start';
  return list.filter(c => { const t = Date.parse(c[key]); return t >= s && t < e; });
}
const campaignSummary = (c, m) => ({ id: c.id, title: c.title, state: c.state, kind: c.kind, category: c.category, brand: c.brand, venue: c.venue,
  quota: c.quota, recruit_start: c.recruit_start, review_due: c.review_due, rates: visibleRates(m.rates),
  counts: pick(m.counts, ['valid', 'selected', 'obligated', 'experienced', 'submitted', 'approved', 'approved_contents', 'quota']) });
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
const COUNT_KEYS = ['total', 'valid', 'cancelled', 'selected', 'unselected', 'selection_cancelled', 'excepted', 'obligated', 'experienced',
  'no_show', 'disputed', 'delayed', 'in_progress', 'review_obligated', 'submitted', 'not_submitted', 'submission_versions', 'approved',
  'approved_contents', 'pending', 'in_changes', 'changes_people', 'changes_requests', 'resubmitted', 'rejected', 'due_base', 'on_time', 'quota'];

async function filterOptions(tx, org) {
  const brands = (await tx.query(`SELECT id,profile->>'name' AS name FROM brands WHERE organization_id=$1 ORDER BY 2,1`, [org])).rows;
  const venues = (await tx.query(`SELECT id,profile->>'name' AS name FROM venues WHERE organization_id=$1 ORDER BY 2,1`, [org])).rows;
  const categories = (await tx.query(`SELECT DISTINCT category FROM campaigns WHERE organization_id=$1 ORDER BY 1`, [org])).rows.map(r => r.category);
  return { brands, venues, categories, kinds: ['visit', 'delivery', 'editorial'] };
}

// Dashboard over the organization's campaigns.
export async function businessDashboard(tx, actor, query, now) {
  const org = business(actor);
  const period = resolvePeriod(query, now);
  const cohort = query.get('cohort') || 'recruit';
  choice(cohort, 'cohort', ['recruit', 'ended']);
  const all = filterCampaigns(await orgCampaigns(tx, org), query);
  const current = inCohort(all, cohort, period);
  const previous = period.previous ? inCohort(all, cohort, period.previous) : null;
  const rows = await applicationRows(tx, all.map(c => c.id));
  const ids = new Set(current.map(c => c.id)), prevIds = new Set((previous || []).map(c => c.id));
  const cur = campaignBreakdown(current, rows.filter(r => ids.has(r.campaign_id)), now);
  const prev = previous ? metricsFor(rows.filter(r => prevIds.has(r.campaign_id)), previous.reduce((s, c) => s + c.quota, 0), now) : null;
  const unit = bucketUnit(period);
  const first = rows.reduce((m, r) => !m || r.created_at < m ? r.created_at : m, null);
  const events = eventCounts(rows, period), prevEvents = eventCounts(rows, period.previous);
  return {
    metricVersion: METRIC_VERSION, dataAsOf: now, period, cohort, filters: await filterOptions(tx, org),
    applied: queryParams(query, ['kind', 'category', 'brand_id', 'venue_id']),
    metrics: businessMetrics(),
    summary: { campaigns: current.length, counts: pick(cur.weighted.counts, COUNT_KEYS), rates: visibleRates(cur.weighted.rates),
      simple: pick(cur.simple, businessMetrics().map(m => m.id)), durations: cur.weighted.durations },
    previous: prev && { campaigns: previous.length, counts: pick(prev.counts, COUNT_KEYS), rates: visibleRates(prev.rates) },
    comparison: prev && { rates: pick(compareRates(cur.weighted.rates, prev.rates), businessMetrics().map(m => m.id)),
      counts: pick(compareCounts(cur.weighted.counts, prev.counts), ['valid', 'selected', 'experienced', 'submitted', 'approved', 'approved_contents']) },
    events: { current: events, previous: prevEvents },
    funnel: funnel(cur.weighted.counts),
    channels: channelBreakdown(rows.filter(r => ids.has(r.campaign_id)), now),
    trends: trends(rows, period, unit, bucketLabels(period, unit, first)),
    campaigns: current.map(c => campaignSummary(c, cur.per.find(p => p.id === c.id))),
    notes: NOTES,
  };
}

async function approvedContents(tx, id) {
  const rows = (await tx.query(`SELECT a.channel, s.content, (SELECT max(d.created_at) FROM review_decisions d WHERE d.review_id=r.id AND d.decision='approved') AS approved_at
    FROM applications a JOIN reviews r ON r.application_id=a.id AND r.status='approved'
    JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision WHERE a.campaign_id=$1 ORDER BY approved_at, r.id`, [id])).rows;
  return rows.flatMap(r => [r.content.url, ...(r.content.additional || [])].map((url, i) => ({ channel: r.channel, url, primary: i === 0, approved_at: r.approved_at })));
}
// The organization's most recent earlier campaign for the same brand (or venue), used as "이전 캠페인".
async function previousCampaign(tx, org, c) {
  return (await tx.query(`SELECT ${CAMPAIGN_FIELDS} FROM campaigns c WHERE c.organization_id=$1 AND c.id<>$2 AND c.published_at IS NOT NULL
    AND c.recruit_start < $3 AND (($4::uuid IS NOT NULL AND c.brand_id=$4) OR ($5::uuid IS NOT NULL AND c.venue_id=$5)
      OR ($4::uuid IS NULL AND $5::uuid IS NULL AND c.details->>'brand'=$6))
    ORDER BY c.recruit_start DESC, c.id LIMIT 1`, [org, c.id, c.recruit_start, c.brand_id, c.venue_id, c.brand])).rows[0] || null;
}
export async function campaignCosts(tx, org, id) {
  const rows = (await tx.query(`SELECT id,category,basis,amount::float8 AS amount,memo,created_at FROM campaign_cost_records
    WHERE campaign_id=$1 AND organization_id=$2 ORDER BY created_at, id`, [id, org])).rows;
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const byCategory = Object.fromEntries(['product', 'operation', 'other'].map(k => [k, rows.filter(r => r.category === k).reduce((s, r) => s + r.amount, 0)]));
  return { records: rows, total, byCategory, hasEstimate: rows.some(r => r.basis === 'estimated') };
}

export async function businessCampaignAnalytics(tx, actor, id, now) {
  const org = business(actor);
  const c = await ownCampaign(tx, org, id);
  const rows = await applicationRows(tx, [c.id]);
  const m = metricsFor(rows, c.quota, now);
  const start = kstDay(Date.parse(c.recruit_start));
  const end = Math.min(kstDay(Date.parse(c.review_due) + 14 * 86400000), kstDay(Date.parse(now)) + 86400000);
  const range = { start: new Date(start).toISOString(), end: new Date(Math.max(end, start + 86400000)).toISOString() };
  range.days = Math.round((Date.parse(range.end) - start) / 86400000);
  const unit = bucketUnit(range);
  const prevC = await previousCampaign(tx, org, c);
  const prevM = prevC && metricsFor(await applicationRows(tx, [prevC.id]), prevC.quota, now);
  const costs = await campaignCosts(tx, org, c.id);
  const contents = await approvedContents(tx, c.id);
  const result = {
    metricVersion: METRIC_VERSION, dataAsOf: now, campaign: c, metrics: businessMetrics(),
    counts: pick(m.counts, COUNT_KEYS), rates: visibleRates(m.rates), durations: m.durations,
    partial: !['completed', 'cancelled', 'archived'].includes(c.state),
    funnel: funnel(m.counts), channels: channelBreakdown(rows, now), trends: trends(rows, range, unit, bucketLabels(range, unit)),
    contents: { items: contents, total: contents.length, usageNotice: '콘텐츠 열람은 2차 마케팅 활용 권한이 아니에요. 활용하려면 리뷰어 동의를 따로 받아야 해요.' },
    previousCampaign: prevC && { id: prevC.id, title: prevC.title, recruit_start: prevC.recruit_start, rates: visibleRates(prevM.rates),
      comparison: pick(compareRates(m.rates, prevM.rates), businessMetrics().map(x => x.id)) },
    costs: { ...costs,
      perApprovedPerson: costs.total > 0 && m.counts.approved ? costs.total / m.counts.approved : null,
      perApprovedContent: costs.total > 0 && m.counts.approved_contents ? costs.total / m.counts.approved_contents : null,
      notice: '사업자가 직접 입력한 비용 기준 추정치예요. 매출·광고 수익률(ROAS·ROI)은 계산하지 않아요.' },
    notes: NOTES,
  };
  return { ...result, recommendations: recommend(result), recommendationVersion: RECOMMENDATION_VERSION };
}

export async function compareCampaigns(tx, actor, query, now) {
  const org = business(actor);
  const ids = [...new Set((query.get('ids') || '').split(',').filter(Boolean))];
  requireThat(ids.length >= 2 && ids.length <= 5, '비교할 캠페인을 2~5개 골라 주세요.', 422, 'VALIDATION');
  const list = [];
  for (const id of ids) list.push(await ownCampaign(tx, org, id));
  const rows = await applicationRows(tx, list.map(c => c.id));
  const b = campaignBreakdown(list, rows, now);
  return { metricVersion: METRIC_VERSION, dataAsOf: now, metrics: businessMetrics(),
    campaigns: list.map(c => ({ ...campaignSummary(c, b.per.find(p => p.id === c.id)), durations: b.per.find(p => p.id === c.id).durations })),
    weighted: visibleRates(b.weighted.rates), simple: pick(b.simple, businessMetrics().map(m => m.id)), notes: NOTES };
}

// Business-entered campaign cost. Append-only: a correction is a new row with a negative amount.
export async function addCampaignCost(tx, actor, id, b) {
  const org = business(actor);
  const c = await ownCampaign(tx, org, id);
  const key = idempotencyKey(b.idempotencyKey);
  const category = choice(b.category, 'category', ['product', 'operation', 'other']);
  const basis = choice(b.basis, 'basis', ['estimated', 'actual']);
  const amount = integer(b.amount, 'amount', -1000000000, 1000000000);
  if (amount === 0) invalid('amount', '0원은 등록할 수 없어요.');
  const memo = text(b.memo ?? '', 'memo', 300, false);
  const replay = (await tx.query('SELECT * FROM campaign_cost_records WHERE idempotency_key=$1', [key])).rows[0];
  if (replay) {
    requireThat(replay.campaign_id === c.id && replay.organization_id === org && Number(replay.amount) === amount && replay.category === category,
      '같은 요청 키로 다른 비용을 등록할 수 없어요.', 409, 'IDEMPOTENCY_MISMATCH');
    return { ...(await campaignCosts(tx, org, c.id)), replayed: true };
  }
  await tx.query(`INSERT INTO campaign_cost_records(campaign_id,organization_id,category,basis,amount,memo,idempotency_key,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [c.id, org, category, basis, amount, memo, key, actor.id]);
  await audit(tx, actor.id, c.id, 'campaign.cost', c.id, memo || '캠페인 비용 입력', { category, basis, amount });
  return campaignCosts(tx, org, c.id);
}

const RATE_HEADERS = () => businessMetrics().map(m => m.name + (m.unit === 'percent' ? '(%)' : '(배)'));
const rateCells = rates => businessMetrics().map(m => fixed(rates[m.id], m.unit === 'percent' ? 1 : 2));
// CSV exports of the dashboard. Datasets: campaigns (one row per campaign), channels, contents (one campaign).
export async function businessExport(tx, actor, query, now) {
  const org = business(actor);
  const dataset = choice(query.get('dataset'), 'dataset', ['campaigns', 'channels', 'contents']);
  let header, rows, name;
  if (dataset === 'contents') {
    const c = await ownCampaign(tx, org, query.get('campaign_id'));
    header = ['캠페인', '채널', '대표 URL 여부', '승인 시각', '콘텐츠 URL'];
    rows = (await approvedContents(tx, c.id)).map(x => [c.title, x.channel, x.primary ? '대표' : '추가', x.approved_at && new Date(x.approved_at).toISOString(), x.url]);
    name = 'contents-' + c.id;
  } else {
    const d = await businessDashboard(tx, actor, query, now);
    if (dataset === 'campaigns') {
      header = ['캠페인', '상태', '유형', '브랜드', '매장', '모집 시작', '리뷰 마감', '모집 목표', '유효 신청', '선정', '체험 완료', '리뷰 제출', '승인 완료', '승인 콘텐츠 URL', ...RATE_HEADERS()];
      rows = d.campaigns.map(c => [c.title, c.state, c.kind, c.brand, c.venue, new Date(c.recruit_start).toISOString(), new Date(c.review_due).toISOString(),
        c.quota, c.counts.valid, c.counts.selected, c.counts.experienced, c.counts.submitted, c.counts.approved, c.counts.approved_contents, ...rateCells(c.rates)]);
    } else {
      header = ['채널', '유효 신청', '선정', '리뷰 제출', '승인 완료', '승인 콘텐츠 URL'];
      rows = d.channels.map(c => [c.channel, c.valid, c.selected, c.submitted, c.approved, c.approved_contents]);
    }
    name = dataset + '-' + d.period.preset;
  }
  const params = queryParams(query, ['dataset', 'period', 'from', 'to', 'cohort', 'kind', 'category', 'brand_id', 'venue_id', 'campaign_id']);
  await recordExport(tx, actor, 'business', org, dataset, params, rows.length);
  return { filename: 'stampee-analytics-' + name + '.csv', csv: csvText(header, rows), rows: rows.length, metricVersion: METRIC_VERSION };
}

export function registerBusinessAnalyticsRoutes(route) {
  route('GET', /^\/business\/analytics$/, ({ tx, actor, query, now }) => businessDashboard(tx, actor, query, now));
  route('GET', /^\/business\/analytics\/compare$/, ({ tx, actor, query, now }) => compareCampaigns(tx, actor, query, now));
  route('GET', /^\/business\/analytics\/export$/, ({ tx, actor, query, now }) => businessExport(tx, actor, query, now));
  route('GET', /^\/business\/analytics\/campaigns\/([^/]+)$/, ({ tx, actor, m, now }) => businessCampaignAnalytics(tx, actor, m[1], now));
  route('POST', /^\/business\/campaigns\/([^/]+)\/costs$/, ({ tx, actor, m, b }) => addCampaignCost(tx, actor, m[1], b));
}
