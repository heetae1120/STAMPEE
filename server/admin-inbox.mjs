import { audit, one } from './records.mjs';
import { can, requirePermission } from './admin-permissions.mjs';
import { choice, date, invalid, requireThat, text } from './validation.mjs';

// Each source turns live records into actionable work. `permission` is what a person needs both to see the
// item and to triage it; the actual decision still happens in the owning screen and its own API.
export const inboxSources = [
  {kind:'pg_alert',payment:true,permission:'finance.reconcile',label:'결제 및 대사 확인',sql:`
    SELECT order_id::text||'_'||kind AS target,'거래 확인' AS title,kind AS detail,created_at AS since,
      '/admin/orders?id='||order_id AS link FROM sale_alerts WHERE resolved_at IS NULL AND order_id IN (SELECT id FROM sale_orders WHERE mode=$1)`},
  {kind:'sale_refund',payment:true,permission:'refund.review',label:'환불 요청',sql:`
    SELECT id::text AS target,'환불 검토' AS title,state AS detail,created_at AS since,
      '/admin/orders?id='||order_id AS link FROM sale_refunds WHERE state NOT IN ('succeeded','rejected') AND order_id IN (SELECT id FROM sale_orders WHERE mode=$1)`},
  {kind:'shortfall',payment:true,permission:'refund.review',label:'모집 미달',sql:`
    SELECT o.id::text AS target,c.title,'미달 검토' AS detail,c.recruit_end AS since,
      '/admin/orders?id='||o.id AS link FROM sale_orders o JOIN campaigns c ON c.id=o.campaign_id
      WHERE o.mode=$1 AND c.state IN ('closed','selecting') AND o.state IN ('paid','partial','promotion')
      AND EXISTS(SELECT 1 FROM sale_rights r WHERE r.order_id=o.id AND r.state='consumed')
      AND c.quota>(SELECT count(*) FROM applications a WHERE a.campaign_id=c.id AND
        CASE WHEN c.state='closed' THEN a.status NOT IN ('cancelled','excluded') ELSE a.status='selected' END)`},
  {kind:'verification',permission:'verification.review',label:'사업자 인증',sql:`
    SELECT organization_id AS target,'사업자 인증 검수' AS title, state||' · '||revision||'차' AS detail,
      submitted_at AS since,'/admin/verification?id='||organization_id AS link,version AS record_version
    FROM verification_cases WHERE state IN ('submitted','under_review')`},
  {kind:'business_protection',permission:'verification.review',label:'기존 참여자 보호',sql:`
    SELECT organization_id AS target,'진행 캠페인 및 보상 검토' AS title,state AS detail, updated_at AS since,
      '/admin/verification?id='||organization_id AS link,version AS record_version FROM verification_cases WHERE review_open`},
  {kind:'privacy_request',permission:'privacy.manage',label:'개인정보 요청',sql:`
    SELECT id::text AS target,'개인정보 요청' AS title, kind AS detail,created_at AS since,
      '/admin/privacy' AS link,version AS record_version FROM privacy_requests WHERE state IN ('received','reviewing')`},
  { kind: 'campaign_review', permission: 'campaign.manage', label: '캠페인 검토', sql: `
    SELECT c.id::text AS target, c.title, o.name AS detail,
      COALESCE((SELECT max(e.created_at) FROM audit_events e WHERE e.campaign_id=c.id AND e.action='campaign.state'), c.created_at) AS since,
      '/admin?campaign='||c.id AS link, c.version AS record_version
    FROM campaigns c JOIN organizations o ON o.id=c.organization_id WHERE c.state='pending'` },
  { kind: 'review_moderation', permission: 'review.moderate', label: '리뷰 검수', sql: `
    SELECT r.id::text AS target, c.title, u.nickname||' · '||r.revision||'차 제출' AS detail, s.submitted_at AS since,
      '/admin?campaign='||c.id||'&status=selected' AS link, r.revision AS record_version, s.content->>'url' AS url,
      jsonb_array_length(c.details->'mission') AS missions
    FROM reviews r JOIN review_submissions s ON s.review_id=r.id AND s.revision=r.revision
    JOIN applications a ON a.id=r.application_id JOIN campaigns c ON c.id=a.campaign_id JOIN accounts u ON u.id=a.reviewer_id
    WHERE r.status='submitted'` },
  { kind: 'schedule_request', permission: 'campaign.operate', label: '방문 일정 변경 요청', sql: `
    SELECT a.id::text AS target, c.title, u.nickname||' · '||left(o.schedule_request,80) AS detail, o.updated_at AS since,
      '/admin?campaign='||c.id AS link
    FROM operations o JOIN applications a ON a.id=o.application_id JOIN campaigns c ON c.id=a.campaign_id JOIN accounts u ON u.id=a.reviewer_id
    WHERE o.schedule_request IS NOT NULL AND c.state='experiencing'` },
  { kind: 'experience_dispute', permission: 'campaign.operate', label: '체험 진행 분쟁 상태', sql: `
    SELECT a.id::text AS target, c.title, u.nickname AS detail, o.updated_at AS since, '/admin?campaign='||c.id AS link
    FROM operations o JOIN applications a ON a.id=o.application_id JOIN campaigns c ON c.id=a.campaign_id JOIN accounts u ON u.id=a.reviewer_id
    WHERE o.state='disputed' AND c.state IN ('experiencing','reviewing')` },
  { kind: 'overdue_review', permission: 'campaign.operate', label: '리뷰 마감 경과', sql: `
    SELECT a.id::text AS target, c.title, u.nickname||(CASE WHEN r.status='changes' THEN ' · 보완 요청 후 미제출' ELSE ' · 미제출' END) AS detail,
      c.review_due AS since, '/admin?campaign='||c.id AS link
    FROM applications a JOIN campaigns c ON c.id=a.campaign_id JOIN operations o ON o.application_id=a.id
    JOIN accounts u ON u.id=a.reviewer_id LEFT JOIN reviews r ON r.application_id=a.id
    WHERE a.status='selected' AND o.state='completed' AND c.state IN ('experiencing','reviewing','completed')
      AND c.review_due<$1 AND (r.id IS NULL OR r.status='changes')
      AND NOT EXISTS (SELECT 1 FROM reviewer_activity_exceptions x WHERE x.application_id=a.id)` },
  { kind: 'venue_verification', permission: 'business.verify', label: '매장 검증', sql: `
    SELECT v.id::text AS target, v.profile->>'name' AS title, o.name AS detail, NULL::timestamptz AS since, '/admin/business' AS link
    FROM venues v JOIN organizations o ON o.id=v.organization_id WHERE NOT v.verified` },
  { kind: 'reviewer_support', permission: 'support.reply', label: '리뷰어 문의', sql: `
    SELECT i.id::text AS target, i.subject AS title, u.nickname AS detail,
      COALESCE((SELECT max(r.created_at) FROM reviewer_case_replies r WHERE r.case_id=i.id AND r.author_id=i.reviewer_id), i.created_at) AS since,
      '/admin/support?case='||i.id AS link
    FROM reviewer_cases i JOIN accounts u ON u.id=i.reviewer_id WHERE i.state IN ('received','checking')` },
  { kind: 'business_inquiry', permission: 'support.reply', label: '사업자 문의', sql: `
    SELECT i.id::text AS target, i.subject AS title, COALESCE(o.name, i.contact->>'name', '비회원 문의') AS detail, i.created_at AS since,
      '/admin/business' AS link
    FROM business_inquiries i LEFT JOIN organizations o ON o.id=i.organization_id WHERE i.state IN ('received','checking','follow_up')` },
];

const DEFAULT_STALE_HOURS = 48;
// Replaced by platform settings in admin-content.mjs (inbox.stale_hours, support.reply_target_hours).
export const inboxConfig = { staleHours: async () => DEFAULT_STALE_HOURS };

export async function inboxItems(tx, actor, now, onlyKind) {
  const sources = inboxSources.filter(s => can(actor, s.permission) && (!onlyKind || s.kind === onlyKind));
  const items = [];
  for (const source of sources) {
    const rows = (await tx.query(source.sql, source.payment ? [tx.gateway?.mode??'OFF'] : source.sql.includes('$1') ? [now] : [])).rows;
    for (const row of rows) items.push({ kind: source.kind, label: source.label, ...row });
  }
  if (!items.length) return items;
  const overlay = (await tx.query(`SELECT w.*, u.nickname AS assignee_name FROM admin_work_items w
    LEFT JOIN accounts u ON u.id=w.assignee_id WHERE (w.kind, w.target) IN (SELECT * FROM unnest($1::text[], $2::text[]))`,
    [items.map(i => i.kind), items.map(i => i.target)])).rows;
  const byKey = new Map(overlay.map(o => [o.kind + '|' + o.target, o]));
  const staleMs = {};
  for (const source of sources) staleMs[source.kind] = (await inboxConfig.staleHours(tx, source.kind)) * 3600000;
  return items.map(item => {
    const o = byKey.get(item.kind + '|' + item.target);
    const snoozed = o?.status === 'snoozed' && Date.parse(o.snoozed_until) > Date.parse(now);
    return { ...item, status: o ? (o.status === 'snoozed' && !snoozed ? 'open' : o.status) : 'open',
      assignee_id: o?.assignee_id ?? null, assignee_name: o?.assignee_name ?? null, priority: o?.priority ?? 'normal',
      note: o?.note ?? '', flag: o?.flag ?? null, snoozed_until: snoozed ? o.snoozed_until : null, version: o?.version ?? 0,
      stale: !!item.since && Date.parse(now) - Date.parse(item.since) > staleMs[item.kind] };
  });
}

export async function inbox(tx, actor, query, now) {
  requirePermission(actor, 'inbox.read');
  const kind = query.get('kind') || '';
  if (kind) choice(kind, 'kind', inboxSources.map(s => s.kind));
  const view = choice(query.get('view') || 'active', 'view', ['active', 'mine', 'unassigned', 'snoozed', 'all']);
  const all = await inboxItems(tx, actor, now, kind || null);
  const filtered = all.filter(item => view === 'all' ? true : view === 'snoozed' ? item.status === 'snoozed'
    : item.status !== 'snoozed' && (view === 'mine' ? item.assignee_id === actor.id : view === 'unassigned' ? !item.assignee_id : true));
  filtered.sort((a, b) => (b.priority === 'high') - (a.priority === 'high') || (b.stale - a.stale)
    || (Date.parse(a.since ?? now) - Date.parse(b.since ?? now)) || a.target.localeCompare(b.target));
  const counts = {};
  for (const item of all) if (item.status !== 'snoozed') counts[item.kind] = (counts[item.kind] ?? 0) + 1;
  const kinds = inboxSources.filter(s => can(actor, s.permission)).map(({ kind, label }) => ({ kind, label, count: counts[kind] ?? 0 }));
  return { items: filtered, kinds, view, canAssign: can(actor, 'inbox.assign'),
    canDecide: { campaign: can(actor, 'campaign.manage'), review: can(actor, 'review.moderate') } };
}

export async function assignees(tx, actor, query) {
  requirePermission(actor, 'inbox.read');
  const source = inboxSources.find(s => s.kind === query.get('kind'));
  requireThat(source, '작업 종류를 확인해 주세요.', 422, 'VALIDATION');
  return (await tx.query(`SELECT DISTINCT u.id, u.nickname FROM admin_role_assignments a JOIN admin_roles r ON r.id=a.role_id
    JOIN accounts u ON u.id=a.account_id WHERE $1=ANY(r.permissions) ORDER BY u.nickname, u.id`, [source.permission])).rows;
}

export async function updateWorkItem(tx, actor, kind, target, b, now) {
  requirePermission(actor, 'inbox.assign');
  const source = inboxSources.find(s => s.kind === kind);
  requireThat(source, '작업을 찾을 수 없어요.', 404, 'NOT_FOUND');
  requirePermission(actor, source.permission);
  // Only work that currently exists can be triaged; this also blocks writing notes against arbitrary ids.
  const current = (await inboxItems(tx, actor, now, kind)).find(item => item.target === target);
  requireThat(current, '이미 처리됐거나 없는 작업이에요.', 404, 'NOT_FOUND');
  const status = choice(b.status, 'status', ['open', 'in_progress', 'snoozed']);
  const priority = choice(b.priority ?? current.priority, 'priority', ['normal', 'high']);
  const note = text(b.note ?? '', 'note', 1000, false);
  const snoozedUntil = status === 'snoozed' ? date(b.snoozedUntil, 'snoozedUntil') : null;
  if (snoozedUntil) requireThat(Date.parse(snoozedUntil) > Date.parse(now) && Date.parse(snoozedUntil) - Date.parse(now) <= 14 * 86400000,
    '보류는 지금부터 14일 안의 시간까지 설정할 수 있어요.', 422, 'VALIDATION');
  let assignee = b.assigneeId ?? null;
  if (assignee !== null) {
    if (typeof assignee !== 'string') invalid('assigneeId');
    await one(tx, `SELECT 1 FROM admin_role_assignments a JOIN admin_roles r ON r.id=a.role_id
      WHERE a.account_id=$1 AND $2=ANY(r.permissions) LIMIT 1`, [assignee, source.permission]);
  }
  const existing = (await tx.query('SELECT * FROM admin_work_items WHERE kind=$1 AND target=$2 FOR UPDATE', [kind, target])).rows[0];
  requireThat(b.version === (existing?.version ?? 0), '다른 담당자가 먼저 수정했어요. 새로고침해 주세요.', 409, 'VERSION_CONFLICT');
  const row = await one(tx, `INSERT INTO admin_work_items(kind,target,status,assignee_id,priority,snoozed_until,note,updated_by,updated_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT (kind,target) DO UPDATE SET status=excluded.status, assignee_id=excluded.assignee_id, priority=excluded.priority,
      snoozed_until=excluded.snoozed_until, note=excluded.note, updated_by=excluded.updated_by, updated_at=excluded.updated_at,
      version=admin_work_items.version+1
    RETURNING *`, [kind, target, status, assignee, priority, snoozedUntil, note, actor.id, now]);
  await audit(tx, actor.id, null, 'inbox.update', kind + ':' + target, (['verification','privacy_request','business_protection'].includes(kind)?'':note) || '작업 상태 변경',
    { from: existing ? { status: existing.status, assignee: existing.assignee_id, priority: existing.priority } : null,
      to: { status, assignee, priority } });
  return row;
}
