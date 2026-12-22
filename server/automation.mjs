import { audit, notify, one } from './records.mjs';
import { PERMISSIONS, can, requirePermission } from './admin-permissions.mjs';
import { inboxItems } from './admin-inbox.mjs';
import { dashboardExtensions } from './admin-dashboard.mjs';
import { setting } from './admin-content.mjs';
import { requireThat, text, yes } from './validation.mjs';

// The automation runner reads the same inbox sources people see. Its only effects are:
//  - flag a work item once (and raise it to high priority at that moment),
//  - send a deduplicated reminder notification.
// It never changes campaign, application, review, reward, dispute, restriction or ledger records.
const SYSTEM = { id: null, role: 'admin', permissions: Object.keys(PERMISSIONS) };

async function flag(tx, item, label, now) {
  const row = await tx.query(`INSERT INTO admin_work_items(kind,target,priority,flag,flagged_at,updated_at) VALUES($1,$2,'high',$3,$4,$4)
    ON CONFLICT (kind,target) DO UPDATE SET priority='high', flag=excluded.flag, flagged_at=excluded.flagged_at,
      updated_at=excluded.updated_at, version=admin_work_items.version+1
    WHERE admin_work_items.flag IS DISTINCT FROM excluded.flag RETURNING kind`, [item.kind, item.target, label, now]);
  return row.rows.length;
}
const RULES = {
  'review-overdue-reminder': async (tx, items, now) => {
    const due = items.filter(i => i.kind === 'overdue_review');
    let flagged = 0, notified = 0;
    for (const item of due) {
      const a = await one(tx, 'SELECT reviewer_id, campaign_id FROM applications WHERE id=$1', [item.target]);
      const before = (await tx.query('SELECT 1 FROM notifications WHERE dedupe_key=$1', ['overdue-reminder:' + item.target])).rows.length;
      await notify(tx, a.reviewer_id, 'review_overdue', a.campaign_id, '리뷰 제출 마감이 지났어요. 사정이 있다면 문의로 알려 주세요.', 'overdue-reminder:' + item.target);
      if (!before) notified++;
      flagged += await flag(tx, item, '마감 경과 알림 보냄', now);
    }
    return { matched: due.length, flagged, notified };
  },
  'stale-support-flag': async (tx, items, now) => {
    const due = items.filter(i => ['reviewer_support', 'business_inquiry'].includes(i.kind) && i.stale);
    let flagged = 0;
    for (const item of due) flagged += await flag(tx, item, '답변 목표 시간 경과', now);
    return { matched: due.length, flagged, notified: 0 };
  },
  'schedule-request-flag': async (tx, items, now) => {
    const due = items.filter(i => i.kind === 'schedule_request' && i.stale);
    let flagged = 0;
    for (const item of due) flagged += await flag(tx, item, '일정 변경 요청 지연', now);
    return { matched: due.length, flagged, notified: 0 };
  },
  'dispute-idle-flag': async (tx, items, now) => {
    const hours = Number((await setting(tx, 'inbox.stale_hours')) ?? 48);
    const idle = new Set((await tx.query(`SELECT d.id::text AS id FROM disputes d WHERE d.state IN ('open','investigating')
      AND (SELECT max(e.created_at) FROM dispute_events e WHERE e.dispute_id=d.id) < $1::timestamptz - make_interval(hours => $2::int)`, [now, hours])).rows.map(r => r.id));
    const due = items.filter(i => i.kind === 'dispute' && idle.has(i.target));
    let flagged = 0;
    for (const item of due) flagged += await flag(tx, item, '조사 기록 없음', now);
    return { matched: due.length, flagged, notified: 0 };
  },
};

export async function runAutomation(tx, { now, actor = null, trigger = 'schedule' }) {
  const rules = (await tx.query('SELECT id FROM automation_rules WHERE enabled ORDER BY id')).rows.map(r => r.id).filter(id => RULES[id]);
  const items = rules.length ? await inboxItems(tx, SYSTEM, now) : [];
  const results = {};
  for (const id of rules) results[id] = await RULES[id](tx, items, now);
  const run = await one(tx, `INSERT INTO automation_runs(trigger,actor_id,results,started_at) VALUES($1,$2,$3,$4) RETURNING *`,
    [trigger, actor, JSON.stringify(results), now]);
  if (Object.values(results).some(r => r.flagged || r.notified))
    await audit(tx, actor, null, 'automation.run', run.id, trigger === 'manual' ? '자동화 수동 실행' : '자동화 정기 실행', results);
  return run;
}
export function runScheduledAutomation(db, now = new Date().toISOString()) {
  return db.transaction(tx => runAutomation(tx, { now }));
}

export async function automationOverview(tx, actor) {
  requirePermission(actor, 'automation.read');
  const rules = (await tx.query('SELECT * FROM automation_rules ORDER BY id')).rows;
  const runs = (await tx.query('SELECT id,trigger,actor_id,results,started_at,finished_at FROM automation_runs ORDER BY finished_at DESC, id LIMIT 20')).rows;
  return { rules, runs, limits: '자동화는 작업함 표시와 중복 없는 알림만 해요. 승인·반려·제재·분쟁 종결·스탬프 회수·재고 조정·캠페인 종료는 하지 않아요.' };
}
export async function updateRule(tx, actor, id, b) {
  requirePermission(actor, 'automation.manage');
  const rule = await one(tx, 'SELECT * FROM automation_rules WHERE id=$1 FOR UPDATE', [id]);
  requireThat(b.version === rule.version, '다른 담당자가 먼저 바꿨어요. 새로고침해 주세요.', 409, 'VERSION_CONFLICT');
  const enabled = yes(b.enabled, 'enabled'), reason = text(b.reason, 'reason', 500);
  const row = await one(tx, 'UPDATE automation_rules SET enabled=$2, version=version+1, updated_by=$3, updated_at=now() WHERE id=$1 RETURNING *', [id, enabled, actor.id]);
  await audit(tx, actor.id, null, 'automation.rule', id, reason, { enabled });
  return row;
}
export async function runNow(tx, actor, now) {
  requirePermission(actor, 'automation.run');
  return runAutomation(tx, { now, actor: actor.id, trigger: 'manual' });
}

dashboardExtensions.push(async (tx, actor, sections, since, now) => {
  if (!can(actor, 'automation.read')) return;
  const last = (await tx.query('SELECT results FROM automation_runs ORDER BY finished_at DESC, id LIMIT 1')).rows[0];
  // Only work-item overlays can carry flags. Avoid loading every inbox source
  // on every dashboard view, but still exclude resolved or inaccessible work.
  const kinds = await tx.query("SELECT DISTINCT kind FROM admin_work_items WHERE flag IS NOT NULL AND flag <> ''");
  let flags_open = 0;
  for (const {kind} of kinds.rows) {
    const items = await inboxItems(tx, actor, now, kind);
    flags_open += items.filter(item => item.flag).length;
  }
  sections.automation = { flags_open,
    last_run_matched: last ? Object.values(last.results).reduce((n, r) => n + r.matched, 0) : 0 };
});
