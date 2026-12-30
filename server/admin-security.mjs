import { audit, one } from './records.mjs';
import { PERMISSIONS, requirePermission } from './admin-permissions.mjs';
import { choice, date, integer, requireThat, text } from './validation.mjs';
import { access, secure } from './compliance/common.mjs';

// Start with members, not profiles or organizations. Both appear after signup.
export async function memberDirectory({ tx, actor, query }) {
  secure(tx);
  requirePermission(actor, 'privacy.manage');
  requireThat(actor.adminRoles.includes('SUPER_ADMIN'), '최고 관리자만 볼 수 있어요.', 403, 'FORBIDDEN');
  const role = choice(query.get('role') ?? 'all', 'role', ['all', 'business', 'reviewer']);
  const detailed=query.has('channel');
  const channel=choice(query.get('channel')??'all','channel',['all','email','kakao','naver','owner_trial','unknown']);
  const page = integer(Number(query.get('page') ?? 1), 'page', 1, 1_000_000);
  const size = 20;
  await access(tx, actor.id, 'members', 'privacy.members');
  const totals = await one(tx, `SELECT count(*) FILTER (WHERE role='business')::int AS business,
    count(*) FILTER (WHERE role='reviewer')::int AS reviewer FROM members
      WHERE $1='all' OR signup_channel=$1`,[channel]);
  const channels=detailed?(await tx.query(`SELECT m.signup_channel AS channel,count(*)::int AS total,
    count(*) FILTER (WHERE a.created_at>=now()-interval '7 days')::int AS week
    FROM members m JOIN accounts a ON a.id=m.account_id
    WHERE m.role IN ('business','reviewer') AND ($1='all' OR m.role=$1)
    GROUP BY m.signup_channel ORDER BY m.signup_channel`,[role])).rows:undefined;
  // Only read the masked address. Multiple organizations must not duplicate a signup.
  const { rows } = await tx.query(`WITH signups AS (
      SELECT m.account_id, m.role, a.created_at, m.status, m.verified_at IS NOT NULL AS verified,
        ${detailed?`m.signup_channel,m.last_login,
          ARRAY(SELECT provider FROM social_identities WHERE account_id=m.account_id
            AND m.status<>'WITHDRAWN' ORDER BY provider) AS providers,`:''}
        m.onboarded_at IS NOT NULL AS onboarded,
        CASE WHEN m.status='WITHDRAWN' THEN NULL
          WHEN m.social_verified_at IS NOT NULL THEN '소셜 계정'
          WHEN strpos(m.email,'@')>3 THEN left(m.email,2)||'***@***'
          ELSE '***@***' END AS masked_email
      FROM members m JOIN accounts a ON a.id=m.account_id
      WHERE m.role IN ('business','reviewer') AND ($1='all' OR m.role=$1) AND ($4='all' OR m.signup_channel=$4)
      ORDER BY a.created_at DESC, m.account_id DESC LIMIT $2 OFFSET $3
    )
    SELECT s.*, orgs.total AS organizations, orgs.verified AS verified_organizations
    FROM signups s LEFT JOIN LATERAL (
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE o.state='verified' AND v.state='verified' AND owner.status='ACTIVE')::int AS verified
      FROM memberships b JOIN organization_checks o USING(organization_id)
      JOIN members owner ON owner.account_id=o.owner_id
      LEFT JOIN verification_cases v USING(organization_id)
      WHERE b.account_id=s.account_id
    ) orgs ON s.role='business'
    ORDER BY s.created_at DESC, s.account_id DESC`, [role, size, (page - 1) * size,channel]);
  const total = role === 'all' ? totals.business + totals.reviewer : totals[role];
  return { rows, totals, channels, page, hasMore: page * size < total };
}

// ---- Admin role management ----
export async function adminAccounts(tx, actor) {
  requirePermission(actor, 'admin.permission.read');
  const roles = (await tx.query('SELECT id,name,description,permissions FROM admin_roles ORDER BY sort_order')).rows;
  const admins = (await tx.query(`SELECT u.id, u.nickname,
      COALESCE(jsonb_agg(jsonb_build_object('role',a.role_id,'granted_by',a.granted_by,'granted_at',a.granted_at) ORDER BY a.granted_at)
        FILTER (WHERE a.role_id IS NOT NULL),'[]') AS roles
    FROM accounts u JOIN account_roles r ON r.account_id=u.id AND r.role='admin'
    LEFT JOIN admin_role_assignments a ON a.account_id=u.id GROUP BY u.id, u.nickname ORDER BY u.nickname`)).rows;
  return { roles, admins, permissions: PERMISSIONS };
}
export async function changeRole(tx, actor, target, b) {
  requirePermission(actor, 'admin.permission.manage');
  const action = choice(b.action, 'action', ['grant', 'revoke']);
  const reason = text(b.reason, 'reason', 500);
  requireThat(target !== actor.id, '자기 계정의 권한은 바꿀 수 없어요. 다른 최고 관리자에게 요청해 주세요.', 403, 'SELF_CHANGE');
  await one(tx, "SELECT account_id FROM account_roles WHERE account_id=$1 AND role='admin'", [target]);
  const role = await one(tx, 'SELECT * FROM admin_roles WHERE id=$1', [text(b.roleId, 'roleId', 40)]);
  // Nobody can hand out a permission they do not hold themselves.
  const missing = role.permissions.filter(p => !actor.permissions.includes(p));
  requireThat(!missing.length, '내가 가진 권한보다 넓은 역할은 부여할 수 없어요.', 403, 'ESCALATION');
  if (action === 'grant') {
    const row = (await tx.query(`INSERT INTO admin_role_assignments(account_id,role_id,granted_by) VALUES($1,$2,$3)
      ON CONFLICT DO NOTHING RETURNING *`, [target, role.id, actor.id])).rows[0];
    requireThat(row, '이미 가진 역할이에요.', 409, 'DUPLICATE');
  } else {
    if (role.id === 'SUPER_ADMIN') {
      // Lock every SUPER_ADMIN assignment so two concurrent revocations cannot both pass the count check.
      const supers = (await tx.query("SELECT account_id FROM admin_role_assignments WHERE role_id='SUPER_ADMIN' FOR UPDATE")).rows;
      requireThat(supers.length > 1 || !supers.some(s => s.account_id === target), '마지막 최고 관리자는 회수할 수 없어요.', 409, 'LAST_SUPER_ADMIN');
    }
    const removed = await tx.query('DELETE FROM admin_role_assignments WHERE account_id=$1 AND role_id=$2 RETURNING role_id', [target, role.id]);
    requireThat(removed.rows.length, '가지고 있지 않은 역할이에요.', 409, 'INVALID_STATE');
  }
  await tx.query('DELETE FROM login_sessions WHERE account_id=$1',[target]);
  await tx.query("DELETE FROM auth_links WHERE account_id=$1 AND purpose='admin'",[target]);
  await audit(tx, actor.id, null, 'admin.role.' + action, target, reason, { role: role.id });
  return { account: target, role: role.id, action };
}

// ---- Audit log (read-only; the table rejects updates and deletes) ----
const LIMIT = 100;
function filters(actor, query) {
  const where = [], params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', '$' + params.length)); };
  const actorId = query.get('actor'); if (actorId) add('e.actor_id = ?', text(actorId, 'actor', 80));
  const action = query.get('action'); if (action) add("e.action LIKE ? || '%'", text(action, 'action', 80).replace(/[%_\\]/g, '\\$&'));
  const target = query.get('target'); if (target) add('e.target = ?', text(target, 'target', 120));
  const from = query.get('from'); if (from) add('e.created_at >= ?', date(from, 'from'));
  const to = query.get('to'); if (to) add('e.created_at < ?', date(to, 'to'));
  return { where, params };
}
export async function auditLog(tx, actor, query) {
  requirePermission(actor, 'audit.read');
  const { where, params } = filters(actor, query);
  const before = query.get('before');
  if (before) {
    const [at, id] = before.split('|');
    params.push(date(at, 'before'), text(id ?? '', 'before', 40));
    where.push(`(e.created_at, e.id::text) < ($${params.length - 1}::timestamptz, $${params.length})`);
  }
  const rows = (await tx.query(`SELECT e.id, e.actor_id, u.nickname AS actor_name, e.campaign_id, e.action, e.target, e.reason, e.changes, e.created_at
    FROM audit_events e LEFT JOIN accounts u ON u.id=e.actor_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY e.created_at DESC, e.id::text DESC LIMIT ${LIMIT + 1}`, params)).rows;
  const page = rows.slice(0, LIMIT);
  const last = page.at(-1);
  return { rows: page, next: rows.length > LIMIT && last ? new Date(last.created_at).toISOString() + '|' + last.id : null };
}
// Spreadsheet apps execute cells that start with = + - @ or control characters; prefix those with a quote.
export const csvCell = value => '"' + String(value ?? '').replace(/^[\s﻿]*[=+\-@\u0009\u000D\u000A]/u, match => "'" + match).replaceAll('"', '""') + '"';
export async function exportAudit(tx, actor, query, now) {
  requirePermission(actor, 'audit.export');
  const { where, params } = filters(actor, query);
  requireThat(query.get('from'), '내보낼 기간의 시작을 정해 주세요.', 422, 'VALIDATION');
  const rows = (await tx.query(`SELECT e.created_at, e.actor_id, e.action, e.target, e.reason, e.changes FROM audit_events e
    WHERE ${where.join(' AND ')} ORDER BY e.created_at, e.id LIMIT 5001`, params)).rows;
  requireThat(rows.length <= 5000, '한 번에 5,000건까지 내보낼 수 있어요. 기간을 줄여 주세요.', 422, 'TOO_MANY');
  const header = ['일시(UTC)', '처리자', '작업', '대상', '사유', '변경'];
  const body = rows.map(r => [new Date(r.created_at).toISOString(), r.actor_id ?? '시스템', r.action, r.target, r.reason, JSON.stringify(r.changes)]);
  await audit(tx, actor.id, null, 'audit.export', 'audit_events', '감사 로그 내보내기', { rows: rows.length, query: Object.fromEntries(query) });
  return { filename: 'stampee-audit-' + now.slice(0, 10) + '.csv', csv: '﻿' + [header, ...body].map(r => r.map(csvCell).join(',')).join('\r\n') };
}
