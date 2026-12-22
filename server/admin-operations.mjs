import { randomUUID } from 'node:crypto';
import { audit, notify, one } from './records.mjs';
import { can, requirePermission } from './admin-permissions.mjs';
import { balance, idempotencyKey, lockAdjustment } from './rewards.mjs';
import { choice, integer, invalid, requireThat, text, uuid } from './validation.mjs';

// ---- Stamp ledger (read-only view + idempotent adjustments) ----
export async function stampAccounts(tx, actor, query) {
  requirePermission(actor, 'stamp.read');
  const q = '%' + (query.get('q') ?? '').slice(0, 80) + '%';
  return (await tx.query(`SELECT w.account_id, u.nickname, COALESCE(sum(l.amount),0)::int AS balance, count(l.id)::int AS entries,
      max(l.created_at) AS last_entry
    FROM stamp_wallets w JOIN accounts u ON u.id=w.account_id LEFT JOIN stamp_ledger l ON l.account_id=w.account_id
    WHERE u.nickname ILIKE $1 OR w.account_id ILIKE $1 GROUP BY w.account_id, u.nickname ORDER BY u.nickname LIMIT 200`, [q])).rows;
}
export async function stampLedger(tx, actor, account) {
  requirePermission(actor, 'stamp.read');
  const user = await one(tx, 'SELECT u.id, u.nickname FROM stamp_wallets w JOIN accounts u ON u.id=w.account_id WHERE w.account_id=$1', [account]);
  const entries = (await tx.query(`SELECT l.id, l.amount, l.reason, l.created_at, l.campaign_id, c.title AS campaign_title,
      CASE WHEN l.review_id IS NOT NULL THEN 'review'
        WHEN EXISTS (SELECT 1 FROM reward_redemptions r WHERE r.debit_entry_id=l.id) THEN 'redemption'
        WHEN EXISTS (SELECT 1 FROM reward_redemptions r WHERE r.refund_entry_id=l.id) THEN 'refund'
        WHEN a.ledger_entry_id IS NOT NULL THEN 'adjustment' ELSE 'legacy_adjustment' END AS source,
      a.actor_id AS adjusted_by
    FROM stamp_ledger l LEFT JOIN campaigns c ON c.id=l.campaign_id LEFT JOIN stamp_adjustments a ON a.ledger_entry_id=l.id
    WHERE l.account_id=$1 ORDER BY l.created_at DESC, l.id LIMIT 500`, [account])).rows;
  return { account: user, balance: await balance(tx, account), entries };
}
export async function adjustBalance(tx, actor, b) {
  requirePermission(actor, 'stamp.adjust');
  const key = idempotencyKey(b.idempotencyKey);
  const account = text(b.accountId, 'accountId', 80), amount = integer(b.amount, 'amount', -1000, 1000);
  requireThat(amount !== 0, '조정 수량이 0일 수 없어요.', 422, 'VALIDATION');
  const reason = text(b.reason, 'reason', 500);
  requireThat(reason.length >= 4, '보정 사유를 구체적으로 적어 주세요.', 422, 'VALIDATION');
  await lockAdjustment(tx,'stamps',key);
  const replay = (await tx.query('SELECT * FROM stamp_adjustments WHERE idempotency_key=$1', [key])).rows[0];
  if (replay) {
    requireThat(replay.account_id === account && replay.amount === amount && replay.reason === reason && replay.actor_id === actor.id, '같은 요청 키로 다른 보정을 할 수 없어요.', 409, 'IDEMPOTENCY_MISMATCH');
    return { replayed: true, entryId: replay.ledger_entry_id, balance: await balance(tx, account) };
  }
  await one(tx, 'SELECT account_id FROM stamp_wallets WHERE account_id=$1 FOR UPDATE', [account]);
  const current = await balance(tx, account);
  requireThat(current + amount >= 0, '잔액보다 많이 차감할 수 없어요.', 409, 'INSUFFICIENT_BALANCE');
  const entry = randomUUID();
  await tx.query('INSERT INTO stamp_ledger(id,account_id,amount,reason) VALUES($1,$2,$3,$4)', [entry, account, amount, '운영 보정 · ' + reason]);
  await tx.query(`INSERT INTO stamp_adjustments(idempotency_key,ledger_entry_id,actor_id,account_id,amount,reason)
    VALUES($1,$2,$3,$4,$5,$6)`, [key, entry, actor.id, account, amount, reason]);
  await audit(tx, actor.id, null, 'stamp.adjust', entry, reason, { account, amount });
  await notify(tx, account, 'stamps_adjusted', entry, amount > 0 ? '스탬프 ' + amount + '개가 보정 적립됐어요.' : '스탬프 ' + (-amount) + '개가 보정 차감됐어요.');
  return { replayed: false, entryId: entry, balance: current + amount };
}

// ---- Support: unified list, detail and internal notes. Replies stay on the existing endpoints. ----
const supportKinds = { reviewer_case: 'reviewer_cases', business_inquiry: 'business_inquiries' };
export async function supportList(tx, actor, query) {
  requirePermission(actor, 'support.read');
  const state = query.get('state') || 'open';
  choice(state, 'state', ['open', 'closed', 'all']);
  return (await tx.query(`SELECT * FROM (
      SELECT 'reviewer_case' AS kind, i.id, i.subject, i.kind AS topic, i.state, i.created_at, u.nickname AS requester, c.title AS campaign_title,
        i.state IN ('received','checking','more_info') AS open,
        (SELECT count(*)::int FROM support_notes n WHERE n.target_kind='reviewer_case' AND n.target_id=i.id) AS notes
      FROM reviewer_cases i JOIN accounts u ON u.id=i.reviewer_id LEFT JOIN campaigns c ON c.id=i.campaign_id
      UNION ALL
      SELECT 'business_inquiry', i.id, i.subject, i.kind, i.state, i.created_at, COALESCE(o.name, i.contact->>'name', '비회원'), c.title,
        i.state IN ('received','checking','follow_up'),
        (SELECT count(*)::int FROM support_notes n WHERE n.target_kind='business_inquiry' AND n.target_id=i.id)
      FROM business_inquiries i LEFT JOIN organizations o ON o.id=i.organization_id LEFT JOIN campaigns c ON c.id=i.campaign_id
    ) s WHERE $1='all' OR ($1='open') = s.open ORDER BY s.created_at DESC, s.id LIMIT 300`, [state])).rows;
}
export async function supportDetail(tx, actor, kind, id) {
  requirePermission(actor, 'support.read');
  choice(kind, 'kind', Object.keys(supportKinds));
  uuid(id);
  const record = kind === 'reviewer_case'
    ? await one(tx, `SELECT i.*, u.nickname AS requester FROM reviewer_cases i JOIN accounts u ON u.id=i.reviewer_id WHERE i.id=$1`, [id])
    : await one(tx, `SELECT i.id,i.kind,i.subject,i.message,i.state,i.created_at,i.campaign_id,i.application_id,i.organization_id,
        COALESCE(o.name, '비회원') AS requester,
        -- Public form contact details are only shown to people who can reply.
        CASE WHEN $2 THEN i.contact ELSE NULL END AS contact
      FROM business_inquiries i LEFT JOIN organizations o ON o.id=i.organization_id WHERE i.id=$1`, [id, can(actor, 'support.reply')]);
  const replies = kind === 'reviewer_case'
    ? (await tx.query(`SELECT r.message, r.created_at, r.author_id=$2 AS from_requester FROM reviewer_case_replies r
        WHERE r.case_id=$1 ORDER BY r.created_at, r.id`, [id, record.reviewer_id])).rows
    : (await tx.query('SELECT message, created_at, false AS from_requester FROM business_inquiry_replies WHERE inquiry_id=$1 ORDER BY created_at, id', [id])).rows;
  const notes = (await tx.query(`SELECT n.id, n.message, n.created_at, u.nickname AS author FROM support_notes n JOIN accounts u ON u.id=n.author_id
    WHERE n.target_kind=$1 AND n.target_id=$2 ORDER BY n.created_at, n.id`, [kind, id])).rows;
  const disputes = can(actor, 'dispute.read') ? (await tx.query(`SELECT id, kind, state, summary FROM disputes
    WHERE ${kind === 'reviewer_case' ? 'reviewer_case_id' : 'inquiry_id'}=$1 ORDER BY created_at`, [id])).rows : [];
  return { kind, record, replies, notes, disputes };
}
export async function addSupportNote(tx, actor, kind, id, b) {
  requirePermission(actor, 'support.reply');
  choice(kind, 'kind', Object.keys(supportKinds));
  await one(tx, 'SELECT id FROM ' + supportKinds[kind] + ' WHERE id=$1', [uuid(id)]);
  const row = await one(tx, 'INSERT INTO support_notes(target_kind,target_id,author_id,message) VALUES($1,$2,$3,$4) RETURNING id, created_at',
    [kind, id, actor.id, text(b.message, 'message', 2000)]);
  await audit(tx, actor.id, null, 'support.note', kind + ':' + id, '내부 메모 추가');
  return row;
}

// ---- Disputes: records of an investigation. Opening or closing one never sanctions anyone, forfeits stamps
// or changes campaign, review or reward records; any such action is a separate, permissioned human decision. ----
const disputeKinds = ['no_show', 'shipping', 'content', 'conduct', 'reward', 'other'];
export async function disputes(tx, actor, query) {
  requirePermission(actor, 'dispute.read');
  const state = query.get('state') || 'active';
  choice(state, 'state', ['active', 'closed', 'all']);
  return (await tx.query(`SELECT d.*, c.title AS campaign_title, u.nickname AS assignee_name,
      (SELECT count(*)::int FROM dispute_events e WHERE e.dispute_id=d.id) AS events
    FROM disputes d LEFT JOIN campaigns c ON c.id=d.campaign_id LEFT JOIN accounts u ON u.id=d.assignee_id
    WHERE $1='all' OR ($1='active') = (d.state IN ('open','investigating')) ORDER BY d.created_at DESC, d.id LIMIT 200`, [state])).rows;
}
export async function disputeDetail(tx, actor, id) {
  requirePermission(actor, 'dispute.read');
  const dispute = await one(tx, 'SELECT * FROM disputes WHERE id=$1', [uuid(id)]);
  const events = (await tx.query(`SELECT e.kind, e.message, e.changes, e.created_at, u.nickname AS actor FROM dispute_events e
    JOIN accounts u ON u.id=e.actor_id WHERE e.dispute_id=$1 ORDER BY e.created_at, e.id`, [id])).rows;
  return { dispute, events };
}
export async function openDispute(tx, actor, b) {
  requirePermission(actor, 'dispute.manage');
  const key = b.idempotencyKey === undefined ? null : idempotencyKey(b.idempotencyKey);
  if (key) {
    const replay = (await tx.query('SELECT * FROM disputes WHERE idempotency_key=$1', [key])).rows[0];
    if (replay) return replay;
  }
  const kind = choice(b.kind, 'kind', disputeKinds), summary = text(b.summary, 'summary', 1000);
  const application = b.applicationId ? (await one(tx, 'SELECT id, campaign_id FROM applications WHERE id=$1', [uuid(b.applicationId, 'applicationId')])) : null;
  const reviewerCase = b.reviewerCaseId ? (await one(tx, 'SELECT id, campaign_id, application_id FROM reviewer_cases WHERE id=$1', [uuid(b.reviewerCaseId, 'reviewerCaseId')])) : null;
  const inquiry = b.inquiryId ? (await one(tx, 'SELECT id, campaign_id, application_id FROM business_inquiries WHERE id=$1', [uuid(b.inquiryId, 'inquiryId')])) : null;
  const applicationId = application?.id ?? reviewerCase?.application_id ?? inquiry?.application_id ?? null;
  const campaignId = application?.campaign_id ?? reviewerCase?.campaign_id ?? inquiry?.campaign_id ?? null;
  const row = await one(tx, `INSERT INTO disputes(kind,summary,application_id,campaign_id,reviewer_case_id,inquiry_id,opened_by,idempotency_key)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [kind, summary, applicationId, campaignId, reviewerCase?.id ?? null, inquiry?.id ?? null, actor.id, key]);
  await tx.query("INSERT INTO dispute_events(dispute_id,actor_id,kind,message) VALUES($1,$2,'opened',$3)", [row.id, actor.id, summary]);
  await audit(tx, actor.id, campaignId, 'dispute.open', row.id, summary, { kind });
  return row;
}
export async function disputeEvent(tx, actor, id, b) {
  requirePermission(actor, 'dispute.manage');
  const d = await one(tx, 'SELECT * FROM disputes WHERE id=$1 FOR UPDATE', [uuid(id)]);
  requireThat(b.version === d.version, '다른 담당자가 먼저 수정했어요. 새로고침해 주세요.', 409, 'VERSION_CONFLICT');
  requireThat(['open', 'investigating'].includes(d.state), '종결된 분쟁이에요. 새 분쟁으로 접수해 주세요.', 409, 'INVALID_STATE');
  const type = choice(b.type, 'type', ['note', 'state', 'assign']);
  const message = text(b.message, 'message', 2000, type !== 'assign');
  let changes = {};
  if (type === 'state') {
    const next = choice(b.state, 'state', ['investigating', 'resolved', 'dismissed']);
    if (next !== 'investigating') {
      // Closing a dispute is a human decision that needs the separate resolve permission and a written outcome.
      requirePermission(actor, 'dispute.resolve');
      requireThat(message.length >= 10, '종결 사유와 결과를 10자 이상 적어 주세요.', 422, 'VALIDATION');
      await tx.query(`UPDATE disputes SET state=$2, resolution=$3, resolved_by=$4, resolved_at=now(), version=version+1 WHERE id=$1`,
        [id, next, message, actor.id]);
    } else {
      requireThat(d.state === 'open', '이미 조사 중이에요.', 409, 'INVALID_STATE');
      await tx.query("UPDATE disputes SET state='investigating', version=version+1 WHERE id=$1", [id]);
    }
    changes = { from: d.state, to: next };
  } else if (type === 'assign') {
    const assignee = b.assigneeId ?? null;
    if (assignee !== null) {
      if (typeof assignee !== 'string') invalid('assigneeId');
      await one(tx, `SELECT 1 FROM admin_role_assignments a JOIN admin_roles r ON r.id=a.role_id
        WHERE a.account_id=$1 AND 'dispute.manage'=ANY(r.permissions) LIMIT 1`, [assignee]);
    }
    await tx.query('UPDATE disputes SET assignee_id=$2, version=version+1 WHERE id=$1', [id, assignee]);
    changes = { from: d.assignee_id, to: assignee };
  } else {
    await tx.query('UPDATE disputes SET version=version+1 WHERE id=$1', [id]);
  }
  await tx.query('INSERT INTO dispute_events(dispute_id,actor_id,kind,message,changes) VALUES($1,$2,$3,$4,$5)', [id, actor.id, type, message, changes]);
  await audit(tx, actor.id, d.campaign_id, 'dispute.' + type, id, message || '분쟁 담당자 변경', changes);
  return one(tx, 'SELECT * FROM disputes WHERE id=$1', [id]);
}
