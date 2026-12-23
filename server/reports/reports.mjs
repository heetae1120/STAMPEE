import {renderStored} from './cache.mjs';
import {enqueue} from '../queue.mjs';
import { randomUUID } from 'node:crypto';
import { business } from '../business-org.mjs';
import { audit, one } from '../records.mjs';
import { choice, requireThat, uuid } from '../validation.mjs';
import { AfterCommit, FileResult } from '../http-results.mjs';
import { requirePermission } from '../admin-permissions.mjs';
import { businessCampaignAnalytics, businessDashboard, businessMetrics, compareCampaigns } from '../analytics/business.mjs';
import { COUNT_LABELS, METRIC_VERSION } from '../analytics/kpi.mjs';
import { csvText, fixed } from '../analytics/exports.mjs';
import { recommend, RECOMMENDATION_VERSION } from './recommend.mjs';
import { renderPdf } from './pdf.mjs';
import { reportHtml } from './template.mjs';

// Campaign result reports.
// - A report is a frozen snapshot (generated_reports) taken when the business asks for it; later data changes
//   never rewrite it. Re-generating makes a new report with a new id.
// - Ids are random UUIDs and every lookup is scoped to the caller's organization: another organization's id
//   answers 404, the same as a missing one. There are no public share links.
// - PDF files are rendered by a local headless Chromium once and kept in report_renders; downloads (PDF and CSV)
//   are recorded in report_download_events and the audit log, and count against the per-actor export limit.
// - Snapshots hold aggregate numbers only: no reviewer identity, no content URLs, no operator notes.
export const KINDS = { interim: '중간 보고서', final: '최종 결과 보고서', period: '기간 성과 보고서', comparison: '캠페인 비교 보고서' };
export const GENERATE_LIMIT = { count: 20, minutes: 60 };
export const DOWNLOAD_LIMIT = { count: 30, minutes: 10 };
const FINAL_STATES = ['completed', 'archived'];

const CAMPAIGN_KEYS = ['id', 'title', 'state', 'kind', 'category', 'brand', 'venue', 'quota', 'recruit_start', 'recruit_end', 'experience_end', 'review_due'];
const pick = (o, keys) => Object.fromEntries(keys.filter(k => k in o).map(k => [k, o[k]]));

function campaignSection(a) {
  return {
    campaign: pick(a.campaign, CAMPAIGN_KEYS), partial: a.partial, counts: a.counts, rates: a.rates, durations: a.durations,
    funnel: a.funnel, channels: a.channels, approvedContents: a.contents.total, contentNotice: a.contents.usageNotice,
    previousCampaign: a.previousCampaign && pick(a.previousCampaign, ['title', 'recruit_start', 'rates', 'comparison']),
    costs: pick(a.costs, ['total', 'byCategory', 'hasEstimate', 'perApprovedPerson', 'perApprovedContent', 'notice']),
    recommendations: recommend(a),
  };
}

async function snapshotFor(tx, actor, kind, ids, body, now) {
  const org = actor.organization_id;
  const organization = (await one(tx, 'SELECT name FROM organizations WHERE id=$1', [org])).name;
  const base = { kind, kindLabel: KINDS[kind], organization, metricVersion: METRIC_VERSION, recommendationVersion: RECOMMENDATION_VERSION,
    dataAsOf: now, metrics: businessMetrics(), countLabels: COUNT_LABELS };
  if (kind === 'period') {
    const query = new URLSearchParams();
    for (const k of ['period', 'from', 'to', 'cohort']) if (body[k]) query.set(k, String(body[k]));
    const d = await businessDashboard(tx, actor, query, now);
    return { ...base, title: `${KINDS[kind]} · ${d.period.label}`, period: d.period, cohort: d.cohort,
      summary: d.summary, previous: d.previous, comparison: d.comparison, funnel: d.funnel, channels: d.channels,
      campaigns: d.campaigns.map(c => ({ campaign: pick(c, CAMPAIGN_KEYS), counts: c.counts, rates: c.rates })), notes: d.notes };
  }
  const analyses = [];
  for (const id of ids) analyses.push(await businessCampaignAnalytics(tx, actor, id, now));
  const sections = analyses.map(campaignSection);
  if (kind === 'final') requireThat(FINAL_STATES.includes(sections[0].campaign.state),
    '최종 결과 보고서는 완료된 캠페인만 만들 수 있어요. 진행 중이면 중간 보고서를 만들어 주세요.', 422, 'CAMPAIGN_NOT_COMPLETED');
  const title = kind === 'comparison' ? `${KINDS[kind]} · 캠페인 ${ids.length}개` : `${KINDS[kind]} · ${sections[0].campaign.title}`;
  const snapshot = { ...base, title, campaigns: sections, notes: analyses[0].notes };
  if (kind === 'comparison') {
    const c = await compareCampaigns(tx, actor, new URLSearchParams({ ids: ids.join(',') }), now);
    snapshot.comparison = { weighted: c.weighted, simple: c.simple };
  }
  return snapshot;
}

import {conversion} from '../measurement.mjs';
export async function generateReport(tx, actor, b, now) {
  const org = business(actor);
  const kind = choice(b.kind, 'kind', Object.keys(KINDS));
  let ids = [...new Set((Array.isArray(b.campaignIds) ? b.campaignIds : []).map(String))];
  if (kind === 'comparison') requireThat(ids.length >= 2 && ids.length <= 5, '비교할 캠페인을 2~5개 골라 주세요.', 422, 'VALIDATION');
  else if (kind !== 'period') requireThat(ids.length === 1, '보고서를 만들 캠페인을 하나 골라 주세요.', 422, 'VALIDATION');
  ids = ids.map(id => uuid(id));
  const { n } = (await tx.query(`SELECT count(*)::int AS n FROM generated_reports WHERE organization_id=$1
    AND created_at > now() - make_interval(mins => $2)`, [org, GENERATE_LIMIT.minutes])).rows[0];
  requireThat(n < GENERATE_LIMIT.count, `보고서는 한 시간에 ${GENERATE_LIMIT.count}개까지 만들 수 있어요. 잠시 후 다시 시도해 주세요.`, 429, 'RATE_LIMITED');
  const snapshot = await snapshotFor(tx, actor, kind, ids, b, now);
  if (kind === 'period') ids = snapshot.campaigns.map(c => c.campaign.id);
  const id = randomUUID();
  const params = kind === 'period' ? pick(b, ['period', 'from', 'to', 'cohort']) : {};
  await tx.query(`INSERT INTO generated_reports(id,organization_id,campaign_ids,kind,params,metric_version,data_as_of,snapshot,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, org, ids, kind, JSON.stringify(params), METRIC_VERSION, now, JSON.stringify(snapshot), actor.id]);
  await audit(tx, actor.id, ids.length === 1 ? ids[0] : null, 'report.generate', id, snapshot.title, { kind, campaigns: ids, metricVersion: METRIC_VERSION });
  if(tx.native) await enqueue(tx,"pdf",id,{id});
  return reportSummary(await ownReport(tx, org, id));
}

async function ownReport(tx, org, id) {
  return one(tx, `SELECT g.*, (SELECT status FROM report_renders r WHERE r.report_id=g.id ORDER BY created_at DESC LIMIT 1) AS pdf_status,
      (SELECT count(*)::int FROM report_download_events d WHERE d.report_id=g.id) AS downloads
    FROM generated_reports g WHERE g.id=$1 AND g.organization_id=$2`, [uuid(id), org]);
}
const reportSummary = r => ({ id: r.id, kind: r.kind, kindLabel: KINDS[r.kind], title: r.snapshot.title, campaignIds: r.campaign_ids,
  metricVersion: r.metric_version, dataAsOf: r.data_as_of, createdAt: r.created_at, pdfStatus: r.pdf_status || null, downloads: r.downloads });

export async function listReports(tx, actor, query) {
  const org = business(actor);
  const campaign = query.get('campaign_id');
  const rows = (await tx.query(`SELECT g.*, (SELECT status FROM report_renders r WHERE r.report_id=g.id ORDER BY created_at DESC LIMIT 1) AS pdf_status,
      (SELECT count(*)::int FROM report_download_events d WHERE d.report_id=g.id) AS downloads
    FROM generated_reports g WHERE g.organization_id=$1 AND ($2::uuid IS NULL OR $2::uuid = ANY(g.campaign_ids))
    ORDER BY g.created_at DESC, g.id LIMIT 50`, [org, campaign ? uuid(campaign) : null])).rows;
  return { items: rows.map(reportSummary), limits: { generate: GENERATE_LIMIT, download: DOWNLOAD_LIMIT } };
}

export async function getReport(tx, actor, id) {
  const r = await ownReport(tx, business(actor), id);
  return { ...reportSummary(r), snapshot: r.snapshot };
}

async function recordDownload(tx, actor, r, format) {
  const { n } = (await tx.query(`SELECT count(*)::int AS n FROM report_download_events WHERE actor_id=$1
    AND created_at > now() - make_interval(mins => $2)`, [actor.id, DOWNLOAD_LIMIT.minutes])).rows[0];
  requireThat(n < DOWNLOAD_LIMIT.count, `보고서는 ${DOWNLOAD_LIMIT.minutes}분에 ${DOWNLOAD_LIMIT.count}번까지 내려받을 수 있어요. 잠시 후 다시 시도해 주세요.`, 429, 'RATE_LIMITED');
  await tx.query('INSERT INTO report_download_events(report_id,format,actor_id) VALUES($1,$2,$3)', [r.id, format, actor.id]);
  await conversion(tx,actor.id,'report_downloaded',{key:r.id+format});
  await audit(tx, actor.id, r.campaign_ids.length === 1 ? r.campaign_ids[0] : null, 'report.download', r.id, r.snapshot.title + ' ' + format.toUpperCase(),
    { format, kind: r.kind });
}
const fileName = (r, ext) => `stampee-report-${r.kind}-${new Date(r.data_as_of).toISOString().slice(0, 10)}-${r.id.slice(0, 8)}.${ext}`;

// PDF: served from the stored render when there is one; otherwise rendered after the transaction commits
// (the browser can take seconds) and stored in a second transaction together with the download record.
export async function reportPdf(tx, actor, id) {
  const org = business(actor);
  const r = await ownReport(tx, org, id);
  const ready = (await tx.query(`SELECT bytes FROM report_renders WHERE report_id=$1 AND status='ready' ORDER BY created_at DESC LIMIT 1`, [r.id])).rows[0];
  const { n } = (await tx.query(`SELECT count(*)::int AS n FROM report_download_events WHERE actor_id=$1
    AND created_at > now() - make_interval(mins => $2)`, [actor.id, DOWNLOAD_LIMIT.minutes])).rows[0];
  requireThat(n < DOWNLOAD_LIMIT.count, `보고서는 ${DOWNLOAD_LIMIT.minutes}분에 ${DOWNLOAD_LIMIT.count}번까지 내려받을 수 있어요. 잠시 후 다시 시도해 주세요.`, 429, 'RATE_LIMITED');
  if (ready) {
    await recordDownload(tx, actor, r, 'pdf');
    return new FileResult({ body: Buffer.from(ready.bytes), type: 'application/pdf', filename: fileName(r, 'pdf') });
  }
  // The hosted web image serves authorized cached bytes only. A worker owns
  // the render and its retries, even when a download races the first render.
  if(tx.native&&['production','staging'].includes(tx.mode)){
    const job=await one(tx,"SELECT status FROM background_jobs WHERE dedupe_key=$1",['pdf:'+r.id]);
    requireThat(job.status!=='failed','보고서 생성에 실패했어요. 운영자에게 문의해 주세요.',503,'PDF_UNAVAILABLE');
    requireThat(false,'보고서를 생성 중이에요. 잠시 후 다시 내려받아 주세요.',409,'PDF_PENDING');
  }
  return new AfterCommit(async db => {
    let bytes;
    try {
      bytes = db.native ? await db.transaction(t=>renderStored(t,r.id,actor.id)) : await renderPdf(reportHtml(r.snapshot, r.id), { footer: `STAMPEE · ${r.snapshot.organization} · ${r.id.slice(0, 8)}` });
    } catch (error) {
      await db.transaction(t => t.query(`INSERT INTO report_renders(report_id,format,status,error,created_by) VALUES($1,'pdf','failed',$2,$3)`,
        [r.id, String(error.message).slice(0, 500), actor.id]));
      throw error;
    }
    if(!db.native)await db.transaction(t => t.query(`INSERT INTO report_renders(report_id,format,status,bytes,created_by) VALUES($1,'pdf','ready',$2,$3)`,
      [r.id, bytes, actor.id]));
    await db.transaction(t => recordDownload(t, actor, r, 'pdf'));
    return new FileResult({ body: bytes, type: 'application/pdf', filename: fileName(r, 'pdf') });
  });
}

// CSV: the same snapshot in long format (one value per row) so spreadsheets can pivot it.
export function reportCsvRows(s) {
  const rows = [];
  const metricRows = (scope, rates, counts) => {
    for (const m of s.metrics) rows.push([scope, 'rate', m.name, fixed(rates?.[m.id], m.unit === 'percent' ? 1 : 2), m.unit === 'percent' ? '%' : '배',
      m.numerator, m.denominator]);
    for (const [k, v] of Object.entries(counts || {})) rows.push([scope, 'count', s.countLabels[k] || k, v, k === 'approved_contents' ? '건' : '명', '', '']);
  };
  if (s.kind === 'period') {
    metricRows('기간 전체 · ' + s.period.label, s.summary.rates, s.summary.counts);
    if (s.previous) metricRows('이전 기간', s.previous.rates, s.previous.counts);
    for (const c of s.channels) rows.push(['채널 · ' + c.channel, 'count', '승인 콘텐츠 URL', c.approved_contents, '건', '', '']);
  }
  for (const c of s.campaigns) {
    metricRows('캠페인 · ' + c.campaign.title, c.rates, c.counts);
    for (const ch of c.channels || []) rows.push(['캠페인 · ' + c.campaign.title + ' · ' + ch.channel, 'count', '승인 콘텐츠 URL', ch.approved_contents, '건', '', '']);
    if (c.costs) {
      rows.push(['캠페인 · ' + c.campaign.title, 'cost', '입력 비용 합계', c.costs.total, '원', '', '']);
      rows.push(['캠페인 · ' + c.campaign.title, 'cost', '승인 완료 인원당 비용', fixed(c.costs.perApprovedPerson, 0), '원', 'total', 'approved']);
    }
    for (const rec of c.recommendations || []) rows.push(['캠페인 · ' + c.campaign.title, 'recommendation', rec.title, rec.evidence.map(e => e.label + ' ' + e.value).join(' / '), '', '', '']);
  }
  if (s.comparison?.weighted) for (const m of s.metrics) rows.push(['비교 · 가중 평균', 'rate', m.name, fixed(s.comparison.weighted[m.id], m.unit === 'percent' ? 1 : 2),
    m.unit === 'percent' ? '%' : '배', m.numerator, m.denominator]);
  return rows;
}
export async function reportCsv(tx, actor, id) {
  const r = await ownReport(tx, business(actor), id);
  await recordDownload(tx, actor, r, 'csv');
  const meta = [['보고서', 'meta', r.snapshot.title, '', '', '', ''], ['보고서', 'meta', '데이터 기준 시각', new Date(r.data_as_of).toISOString(), '', '', ''],
    ['보고서', 'meta', '지표 버전', r.metric_version, '', '', '']];
  const body = csvText(['구분', '종류', '항목', '값', '단위', '분자', '분모'], [...meta, ...reportCsvRows(r.snapshot)]);
  return new FileResult({ body: Buffer.from(body, 'utf8'), type: 'text/csv; charset=utf-8', filename: fileName(r, 'csv') });
}

// Operator view: report history across organizations, metadata only (no snapshot contents).
export async function adminReports(tx, actor, query) {
  requirePermission(actor, 'report.read');
  const org = query.get('organization_id');
  const rows = (await tx.query(`SELECT g.id,g.kind,g.organization_id,o.name AS organization,g.snapshot->>'title' AS title,g.metric_version,
      g.data_as_of,g.created_at,g.created_by,
      (SELECT status FROM report_renders r WHERE r.report_id=g.id ORDER BY created_at DESC LIMIT 1) AS pdf_status,
      (SELECT count(*)::int FROM report_renders r WHERE r.report_id=g.id AND r.status='failed') AS failed_renders,
      (SELECT count(*)::int FROM report_download_events d WHERE d.report_id=g.id AND d.format='pdf') AS pdf_downloads,
      (SELECT count(*)::int FROM report_download_events d WHERE d.report_id=g.id AND d.format='csv') AS csv_downloads
    FROM generated_reports g JOIN organizations o ON o.id=g.organization_id
    WHERE ($1::text IS NULL OR g.organization_id=$1) ORDER BY g.created_at DESC, g.id LIMIT 100`, [org || null])).rows;
  return { items: rows.map(r => ({ ...r, kindLabel: KINDS[r.kind] })) };
}

export function registerReportRoutes(route) {
  route('GET', /^\/business\/report-files$/, ({ tx, actor, query }) => listReports(tx, actor, query));
  route('POST', /^\/business\/report-files$/, ({ tx, actor, b, now }) => generateReport(tx, actor, b, now));
  route('GET', /^\/business\/report-files\/([^/]+)$/, ({ tx, actor, m }) => getReport(tx, actor, m[1]));
  route('GET', /^\/business\/report-files\/([^/]+)\/pdf$/, ({ tx, actor, m }) => reportPdf(tx, actor, m[1]));
  route('GET', /^\/business\/report-files\/([^/]+)\/csv$/, ({ tx, actor, m }) => reportCsv(tx, actor, m[1]));
}
export function registerAdminReportRoutes(admin) {
  admin('GET', /^\/admin\/console\/reports$/, 'report.read', ({ tx, actor, query }) => adminReports(tx, actor, query));
}
