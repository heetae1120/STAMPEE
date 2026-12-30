import { readFileSync } from 'node:fs';

// HTML for the PDF report, rendered by a local Chromium (see pdf.mjs). Everything comes from the stored
// snapshot, every value is HTML-escaped, and the page needs no network: the Pretendard font is loaded from the
// repository as inline WOFF2. Colors and sizes follow DESIGN.md tokens (ink text, grape single-hue bars, ivory panels).
const FONT = 'data:font/woff2;base64,' + readFileSync(new URL('../../assets/fonts/PretendardVariable.woff2', import.meta.url)).toString('base64');
const T = { ink: '#4A3A42', ink2: '#6f5e66', line: '#eadcc6', ivory: '#FFFCF5', grape: '#7652BA', lav: '#ece5fe', warn: '#b7791f', ok: '#3f8f5f' };

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kst = (iso, time = true) => iso ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  ...(time ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}) }).format(new Date(iso)) : '—';
const num = v => v == null ? '계산 불가' : Number(v).toLocaleString('ko-KR');
const metricValue = (m, v) => v == null ? '계산 불가' : m.unit === 'percent' ? (Math.round(v * 10) / 10).toLocaleString('ko-KR') + '%' : (Math.round(v * 100) / 100) + '배';
const won = v => v == null ? '계산 불가' : Math.round(v).toLocaleString('ko-KR') + '원';
const hours = v => v == null ? '계산 불가' : v < 48 ? Math.round(v * 10) / 10 + '시간' : Math.round(v / 24 * 10) / 10 + '일';
const STATES = { draft: '작성 중', pending: '검토 중', changes: '수정 요청', approved: '승인', scheduled: '모집 예정', open: '모집 중', closed: '모집 마감', selecting: '선정 중',
  experiencing: '체험 중', reviewing: '리뷰 진행', completed: '완료', cancelled: '취소', archived: '보관' };
const KINDS = { visit: '방문형', delivery: '배송형', editorial: '기자단' };
const CHANNEL = { blog: '블로그', instagram: '인스타그램', youtube: '유튜브', shortform: '숏폼' };
const LEVEL = { warn: '주의', good: '좋음', info: '참고' };

function compareText(m, c) {
  if (!c || c.delta == null) return '—';
  const sign = c.delta > 0 ? '+' : '';
  return m.unit === 'percent' ? `${sign}${Math.round(c.delta * 10) / 10}%p` : `${sign}${Math.round(c.delta * 100) / 100}배`;
}
function rateTable(s, rates, counts, previous) {
  const rows = s.metrics.map(m => `<tr><th scope="row">${esc(m.name)}</th><td class="n">${esc(metricValue(m, rates[m.id]))}</td>
    <td class="n">${counts ? esc(num(counts[m.numerator])) + ' / ' + esc(num(counts[m.denominator])) : '—'}</td>
    ${previous ? `<td class="n">${esc(metricValue(m, previous.rates[m.id]))}</td><td class="n">${esc(compareText(m, previous.comparison?.[m.id]))}</td>` : ''}</tr>`).join('');
  return `<table><thead><tr><th scope="col">지표</th><th scope="col" class="n">값</th><th scope="col" class="n">분자 / 분모</th>
    ${previous ? `<th scope="col" class="n">${esc(previous.label)}</th><th scope="col" class="n">차이</th>` : ''}</tr></thead><tbody>${rows}</tbody></table>`;
}
// Funnel in people as horizontal bars (single hue). The numbers are printed next to each bar, so the chart
// never carries information by color alone.
function funnelChart(funnel) {
  const max = Math.max(1, ...funnel.map(f => f.value || 0));
  const W = 560, label = 96, bar = W - label - 72, h = 22, gap = 8;
  const bars = funnel.map((f, i) => {
    const w = Math.max(f.value ? 4 : 0, Math.round(bar * (f.value || 0) / max)), y = i * (h + gap);
    return `<text x="0" y="${y + 15}" font-size="12" fill="${T.ink}">${esc(f.label)}</text>
      <rect x="${label}" y="${y}" width="${w}" height="${h}" rx="4" fill="${T.grape}"/>
      <text x="${label + w + 8}" y="${y + 15}" font-size="12" fill="${T.ink}">${esc(num(f.value))}명</text>`;
  }).join('');
  return `<svg role="img" aria-label="단계별 인원" width="${W}" height="${funnel.length * (h + gap)}" viewBox="0 0 ${W} ${funnel.length * (h + gap)}">${bars}</svg>`;
}
function channelTable(channels) {
  if (!channels?.length) return '<p class="muted">채널별 기록이 없어요.</p>';
  return `<table><thead><tr><th scope="col">채널</th><th scope="col" class="n">유효 신청</th><th scope="col" class="n">선정</th><th scope="col" class="n">리뷰 제출</th>
    <th scope="col" class="n">승인 완료</th><th scope="col" class="n">승인 콘텐츠 URL</th></tr></thead><tbody>${channels.map(c => `<tr><th scope="row">${esc(CHANNEL[c.channel] || c.channel)}</th>
    <td class="n">${num(c.valid)}</td><td class="n">${num(c.selected)}</td><td class="n">${num(c.submitted)}</td><td class="n">${num(c.approved)}</td><td class="n">${num(c.approved_contents)}</td></tr>`).join('')}</tbody></table>`;
}
function recommendations(list) {
  if (!list?.length) return '';
  return `<h3>다음 캠페인을 위한 제안</h3><p class="muted">규칙 기반 제안이에요. 리뷰 내용의 긍정·부정이나 평점은 기준으로 쓰지 않아요.</p>
    <ul class="recs">${list.map(r => `<li><p><b>[${esc(LEVEL[r.level] || r.level)}] ${esc(r.title)}</b></p><p>${esc(r.reason)}</p>
    <p class="muted">근거: ${r.evidence.map(e => esc(e.label) + ' ' + esc(e.value)).join(' · ')}</p></li>`).join('')}</ul>`;
}
function campaignBlock(s, c) {
  const k = c.campaign;
  const prev = c.previousCampaign && { label: '이전 캠페인', rates: c.previousCampaign.rates, comparison: c.previousCampaign.comparison };
  return `<section class="campaign">
    <h2>${esc(k.title)}</h2>
    <p class="muted">${esc(STATES[k.state] || k.state)} · ${esc(KINDS[k.kind] || k.kind)}${k.brand ? ' · ' + esc(k.brand) : ''}${k.venue ? ' · ' + esc(k.venue) : ''}
      · 모집 목표 ${num(k.quota)}명 · 모집 시작 ${esc(kst(k.recruit_start, false))} · 리뷰 마감 ${esc(kst(k.review_due, false))}</p>
    ${c.partial ? '<p class="notice">캠페인이 아직 진행 중이라 일부 지표는 현재까지의 기록 기준이에요.</p>' : ''}
    <h3>핵심 지표</h3>${rateTable(s, c.rates, c.counts, prev)}
    ${c.previousCampaign ? `<p class="muted">이전 캠페인: ${esc(c.previousCampaign.title)} (${esc(kst(c.previousCampaign.recruit_start, false))} 모집)</p>` : ''}
    <div class="avoid"><h3>단계별 인원</h3>${funnelChart(c.funnel)}</div>
    <h3>채널별 결과</h3>${channelTable(c.channels)}
    <h3>진행 시간과 콘텐츠</h3>
    <table><tbody>
      <tr><th scope="row">선정 → 체험 완료 평균</th><td class="n">${esc(hours(c.durations?.selectionToExperienceHours))}</td></tr>
      <tr><th scope="row">체험 → 리뷰 제출 평균</th><td class="n">${esc(hours(c.durations?.experienceToSubmissionHours))}</td></tr>
      <tr><th scope="row">승인 콘텐츠 URL</th><td class="n">${num(c.approvedContents)}건</td></tr>
      <tr><th scope="row">보완 요청 받은 인원 / 요청 횟수</th><td class="n">${num(c.counts.changes_people)}명 / ${num(c.counts.changes_requests)}회</td></tr>
    </tbody></table>
    <p class="muted">${esc(c.contentNotice)}</p>
    ${c.costs && c.costs.total ? `<h3>입력한 비용 기준</h3><table><tbody>
      <tr><th scope="row">비용 합계${c.costs.hasEstimate ? ' (추정 포함)' : ''}</th><td class="n">${esc(won(c.costs.total))}</td></tr>
      <tr><th scope="row">승인 완료 인원당</th><td class="n">${esc(won(c.costs.perApprovedPerson))}</td></tr>
      <tr><th scope="row">승인 콘텐츠 URL당</th><td class="n">${esc(won(c.costs.perApprovedContent))}</td></tr></tbody></table>
      <p class="muted">${esc(c.costs.notice)}</p>` : ''}
    ${recommendations(c.recommendations)}
  </section>`;
}
function comparisonBlock(s) {
  const head = s.campaigns.map(c => `<th scope="col" class="n">${esc(c.campaign.title)}</th>`).join('');
  const rows = s.metrics.map(m => `<tr><th scope="row">${esc(m.name)}</th>${s.campaigns.map(c => `<td class="n">${esc(metricValue(m, c.rates[m.id]))}</td>`).join('')}
    <td class="n">${esc(metricValue(m, s.comparison.weighted[m.id]))}</td><td class="n">${esc(metricValue(m, s.comparison.simple[m.id]))}</td></tr>`).join('');
  return `<section><h2>캠페인 비교</h2><table class="wide"><thead><tr><th scope="col">지표</th>${head}<th scope="col" class="n">가중 평균</th><th scope="col" class="n">단순 평균</th></tr></thead>
    <tbody>${rows}</tbody></table><p class="muted">가중 평균은 모든 캠페인의 인원을 합쳐 계산하고, 단순 평균은 캠페인별 비율을 같은 비중으로 평균해요.</p></section>`;
}
function periodBlock(s) {
  const prev = s.previous && { label: '이전 기간', rates: s.previous.rates, comparison: s.comparison?.rates };
  return `<section><h2>${esc(s.period.label)} 전체</h2><p class="muted">${esc(s.period.text || '')} · 기준: ${s.cohort === 'ended' ? '리뷰 마감일' : '모집 시작일'}이 기간에 속한 캠페인 ${num(s.summary.campaigns)}개</p>
    <h3>핵심 지표</h3>${rateTable(s, s.summary.rates, s.summary.counts, prev)}
    <div class="avoid"><h3>단계별 인원</h3>${funnelChart(s.funnel)}</div>
    <h3>채널별 결과</h3>${channelTable(s.channels)}
    <h3>캠페인별</h3>${s.campaigns.length ? `<table class="wide"><thead><tr><th scope="col">캠페인</th><th scope="col">상태</th><th scope="col" class="n">유효 신청</th><th scope="col" class="n">선정</th>
      <th scope="col" class="n">승인 완료</th><th scope="col" class="n">선정자 대비 승인 완료율</th></tr></thead><tbody>${s.campaigns.map(c => `<tr><th scope="row">${esc(c.campaign.title)}</th>
      <td>${esc(STATES[c.campaign.state] || c.campaign.state)}</td><td class="n">${num(c.counts.valid)}</td><td class="n">${num(c.counts.selected)}</td><td class="n">${num(c.counts.approved)}</td>
      <td class="n">${esc(metricValue({ unit: 'percent' }, c.rates.mission_completion))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">이 기간에 해당하는 캠페인이 없어요.</p>'}</section>`;
}
function definitions(s) {
  return `<section class="defs"><h2>지표 정의 (${esc(s.metricVersion)})</h2><table><thead><tr><th scope="col">지표</th><th scope="col">계산</th><th scope="col">포함·제외</th></tr></thead><tbody>
    ${s.metrics.map(m => `<tr><th scope="row">${esc(m.name)}</th><td>${esc(m.description)}<br><span class="muted">${esc(s.countLabels[m.numerator] || m.numerator)} ÷ ${esc(s.countLabels[m.denominator] || m.denominator)}</span></td>
    <td>포함: ${esc(m.includes)}<br>제외: ${esc(m.excludes)}</td></tr>`).join('')}</tbody></table>
    <ul class="notes">${(s.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}
    <li>이 보고서는 ${esc(kst(s.dataAsOf))} (KST) 기준으로 저장된 스냅샷이에요. 이후 데이터가 바뀌어도 이 보고서는 바뀌지 않아요.</li>
    <li>매출, 광고 수익률(ROAS·ROI), SNS 조회 수는 수집하지 않으므로 포함하지 않아요.</li></ul></section>`;
}

export function reportHtml(s, id) {
  const body = s.kind === 'period' ? periodBlock(s)
    : (s.kind === 'comparison' ? comparisonBlock(s) : '') + s.campaigns.map(c => campaignBlock(s, c)).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(s.title)}</title><style>
@font-face { font-family: 'Pretendard'; font-weight: 100 900; src: url('${FONT}') format('woff2'); }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Pretendard', sans-serif; color: ${T.ink}; font-size: 13px; line-height: 1.55; }
header { border-bottom: 2px solid ${T.grape}; padding-bottom: 16px; margin-bottom: 24px; }
.brand { color: ${T.grape}; font-weight: 800; font-size: 14px; letter-spacing: .04em; margin: 0 0 8px; }
h1 { font-size: 21px; margin: 0 0 8px; } h2 { font-size: 18px; margin: 32px 0 8px; } h3 { font-size: 14px; margin: 24px 0 8px; }
p { margin: 0 0 8px; } .muted { color: ${T.ink2}; font-size: 12px; }
.notice { background: ${T.lav}; padding: 8px 12px; border-radius: 8px; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0; font-size: 12px; } dt { color: ${T.ink2}; } dd { margin: 0; }
table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 8px; page-break-inside: auto; }
tr { page-break-inside: avoid; }
th, td { border-bottom: 1px solid ${T.line}; padding: 4px 8px; text-align: left; vertical-align: top; }
thead th { background: ${T.ivory}; color: ${T.ink2}; font-weight: 600; }
tbody th { font-weight: 600; }
.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.campaign + .campaign { page-break-before: always; }
.avoid { page-break-inside: avoid; }
.recs { list-style: none; padding: 0; margin: 0; } .recs li { background: ${T.ivory}; border: 1px solid ${T.line}; border-radius: 8px; padding: 8px 12px; margin-bottom: 8px; page-break-inside: avoid; }
.defs { page-break-before: always; } .notes { padding-left: 16px; font-size: 12px; color: ${T.ink2}; }
</style></head><body>
<header><p class="brand">STAMPEE</p><h1>${esc(s.title)}</h1>
<dl><dt>사업자</dt><dd>${esc(s.organization)}</dd><dt>보고서 종류</dt><dd>${esc(s.kindLabel)}</dd>
<dt>데이터 기준 시각</dt><dd>${esc(kst(s.dataAsOf))} (KST)</dd><dt>지표 버전</dt><dd>${esc(s.metricVersion)}</dd><dt>보고서 번호</dt><dd>${esc(id)}</dd></dl></header>
${body}${definitions(s)}</body></html>`;
}
