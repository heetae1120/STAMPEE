import { reviewer } from '../campaigns.mjs';
import { invalid } from '../validation.mjs';
import { balance } from '../rewards.mjs';
import { compare, kstDateText, kstMidnight, kstParts, resolvePeriod } from './period.mjs';
import { applicationRows, eventCounts, METRIC_VERSION, METRICS, rates, summarize } from './kpi.mjs';
import { LEDGER_SOURCE, SOURCE_LABELS, sumBySource } from './stamps.mjs';
import { csvText, recordExport } from './exports.mjs';

// Reviewer personal analytics: only the signed-in reviewer's own records. No rankings or comparison with other
// reviewers, and no data about businesses beyond the campaign title and brand the reviewer already sees.
const reviewerMetrics = () => METRICS.filter(m => m.visibility.includes('reviewer'));
const NOTES = [
  '내 신청·체험·리뷰·스탬프 기록만으로 계산했어요. 다른 리뷰어와 비교하지 않아요.',
  '스탬프는 STAMPEE 안에서 리워드로 교환하는 활동 보상이에요. 현금으로 바꿀 수 없어요.',
  '분모가 0이면 "계산 불가"로 표시해요.',
];

async function ledgerRows(tx, account) {
  return (await tx.query(`SELECT l.amount, l.created_at, l.reason, ${LEDGER_SOURCE} AS source
    FROM stamp_ledger l WHERE l.account_id=$1 ORDER BY l.created_at, l.id`, [account])).rows;
}
const inRange = (t, range) => { const v = Date.parse(t); return (!range.start || v >= Date.parse(range.start)) && v < Date.parse(range.end); };
const monthKey = t => kstDateText(Date.parse(t)).slice(0, 7);

// Month window [start, end) in KST for a YYYY-MM string.
function monthRange(text, now) {
  const p = kstParts(Date.parse(now));
  let y = p.y, m = p.m;
  if (text) {
    const match = /^(\d{4})-(\d{2})$/.exec(text);
    if (!match || +match[2] < 1 || +match[2] > 12) invalid('month', 'YYYY-MM 형식으로 입력해 주세요.');
    y = +match[1]; m = +match[2] - 1;
  }
  return { key: y + '-' + String(m + 1).padStart(2, '0'), start: new Date(kstMidnight(y, m, 1)).toISOString(), end: new Date(kstMidnight(y, m + 1, 1)).toISOString(),
    partial: kstMidnight(y, m + 1, 1) > Date.parse(now) };
}

export async function reviewerAnalytics(tx, actor, query, now) {
  reviewer(actor);
  const period = resolvePeriod(query, now, '3m');
  const rows = await applicationRows(tx, { reviewer: actor.id });
  const ledger = await ledgerRows(tx, actor.id);
  const stickers = (await tx.query('SELECT awarded_at FROM user_stickers WHERE account_id=$1', [actor.id])).rows;
  const cohort = range => rows.filter(r => inRange(r.created_at, range));
  const cur = summarize(cohort(period), 0, now), prev = period.previous && summarize(cohort(period.previous), 0, now);
  const curRates = rates(cur.counts), prevRates = prev && rates(prev.counts);
  const ev = eventCounts(rows, period), prevEv = eventCounts(rows, period.previous);
  const stampsIn = range => sumBySource(ledger.filter(l => inRange(l.created_at, range)));

  // Last 12 KST months, oldest first.
  const p = kstParts(Date.parse(now));
  const months = Array.from({ length: 12 }, (_, i) => kstDateText(kstMidnight(p.y, p.m - 11 + i, 1)).slice(0, 7));
  const monthly = months.map(month => {
    const at = f => rows.filter(r => r[f] && monthKey(r[f]) === month && (f !== 'op_done' || r.op_state === 'completed')).length;
    const l = ledger.filter(x => monthKey(x.created_at) === month);
    const sum = src => l.filter(x => x.source === src).reduce((s, x) => s + x.amount, 0);
    return { month, applications: at('created_at'), selections: at('selected_at'), experiences: at('op_done'), approvals: at('approved_at'),
      stampsEarned: sum('earn'), stampsSpent: -sum('spend'), stampsRefunded: sum('refund'), stampsAdjusted: sum('adjust') + sum('legacy_adjust'),
      stickers: stickers.filter(s => monthKey(s.awarded_at) === month).length };
  });

  const month = monthRange(query.get('month'), now);
  const approvedThisMonth = rows.filter(r => r.review_status === 'approved' && r.approved_at && inRange(r.approved_at, month));
  const report = { month: month.key, partial: month.partial,
    events: eventCounts(rows, month), stamps: stampsIn(month),
    stickers: stickers.filter(s => inRange(s.awarded_at, month)).length,
    approved: approvedThisMonth.map(r => ({ title: r.title, brand: r.brand, kind: r.kind, category: r.category, channel: r.channel, approved_at: r.approved_at,
      links: r.approved_content ? [r.approved_content.url, ...(r.approved_content.additional || [])] : [] })) };

  const visible = o => Object.fromEntries(reviewerMetrics().map(m => [m.id, o[m.id]]));
  return {
    metricVersion: METRIC_VERSION, dataAsOf: now, period, metrics: reviewerMetrics(),
    counts: { applications: cur.counts.total, valid: cur.counts.valid, selected: cur.counts.selected, experienced: cur.counts.experienced,
      submitted: cur.counts.submitted, approved: cur.counts.approved, approved_contents: cur.counts.approved_contents, changes_requests: cur.counts.changes_requests,
      on_time: cur.counts.on_time, due_base: cur.counts.due_base, delayed: cur.counts.delayed },
    rates: visible(curRates),
    comparison: prevRates ? Object.fromEntries(reviewerMetrics().map(m => [m.id, compare(curRates[m.id], prevRates[m.id], { rate: true })])) : null,
    events: { current: ev, previous: prevEv, comparison: prevEv ? Object.fromEntries(Object.keys(ev).map(k => [k, compare(ev[k], prevEv[k])])) : null },
    stamps: { balance: await balance(tx, actor.id), period: stampsIn(period), all: sumBySource(ledger), labels: SOURCE_LABELS },
    stickers: { total: stickers.length, period: stickers.filter(s => inRange(s.awarded_at, period)).length },
    monthly, report, notes: NOTES,
  };
}

export async function reviewerExport(tx, actor, query, now) {
  reviewer(actor);
  const type = query.get('type');
  let header, rows;
  if (type === 'activity') {
    const d = await reviewerAnalytics(tx, actor, new URLSearchParams({ period: 'all' }), now);
    header = ['월', '신청', '선정', '체험 완료', '리뷰 승인', '적립 스탬프', '사용 스탬프', '환급 스탬프', '보정 스탬프', '획득 스티커'];
    rows = d.monthly.map(m => [m.month, m.applications, m.selections, m.experiences, m.approvals, m.stampsEarned, m.stampsSpent, m.stampsRefunded, m.stampsAdjusted, m.stickers]);
  } else if (type === 'contents') {
    const list = (await applicationRows(tx, { reviewer: actor.id })).filter(r => r.review_status === 'approved');
    header = ['캠페인', '브랜드', '채널', '승인 시각', '콘텐츠 URL'];
    rows = list.flatMap(r => [r.approved_content.url, ...(r.approved_content.additional || [])].map(url => [r.title, r.brand, r.channel,
      r.approved_at && new Date(r.approved_at).toISOString(), url]));
  } else if (type === 'stamps') {
    header = ['일시', '구분', '변동', '사유'];
    rows = (await ledgerRows(tx, actor.id)).map(l => [new Date(l.created_at).toISOString(), SOURCE_LABELS[l.source], l.amount, l.reason]);
  } else invalid('type', 'activity, contents, stamps 중 하나를 골라 주세요.');
  await recordExport(tx, actor, 'reviewer', null, type, { type }, rows.length);
  return { filename: 'stampee-my-' + type + '.csv', csv: csvText(header, rows), rows: rows.length };
}
export function registerReviewerAnalyticsRoutes(route) {
  route('GET', /^\/reviewer\/analytics$/, ({ tx, actor, query, now }) => reviewerAnalytics(tx, actor, query, now));
  route('GET', /^\/reviewer\/analytics\/export$/, ({ tx, actor, query, now }) => reviewerExport(tx, actor, query, now));
}
