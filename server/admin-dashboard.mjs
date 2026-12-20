import { can, requirePermission } from './admin-permissions.mjs';
import { choice } from './validation.mjs';

const periods = { '7d': 7, '30d': 30, '90d': 90, all: null };

export function periodRange(query, now) {
  const period = choice(query.get('period') ?? '30d', 'period', Object.keys(periods));
  const days = periods[period];
  return { period, from: days ? new Date(Date.parse(now) - days * 86400000).toISOString() : null, to: now };
}

// Every number here is counted from the development database at request time. There are no revenue,
// ROAS or projected figures: the platform has no payment data in this phase.
export async function dashboard(tx, actor, query, now) {
  requirePermission(actor, 'dashboard.read');
  const range = periodRange(query, now);
  const since = range.from ?? '-infinity';
  const sections = {};
  const count = async (sql, params = []) => (await tx.query(sql, params)).rows[0];
  if (actor.adminRoles?.includes('SUPER_ADMIN') && can(actor,'privacy.manage')) {
    sections.members=await count(`SELECT count(*)::int AS total,
      count(*) FILTER(WHERE status='EMAIL_UNVERIFIED')::int AS unverified,
      count(*) FILTER(WHERE role='business' AND status='ACTIVE')::int AS brands,
      count(*) FILTER(WHERE role='reviewer' AND status='ACTIVE')::int AS reviewers
      FROM members WHERE role<>'admin' AND status<>'WITHDRAWN'`);
  }
  if (can(actor,'verification.review')) sections.verification=await count(`SELECT
    count(*) FILTER(WHERE state='submitted')::int AS waiting,
    count(*) FILTER(WHERE state='under_review')::int AS reviewing FROM verification_cases`);
  if (can(actor, 'campaign.read')) {
    const states = (await tx.query('SELECT state,count(*)::int AS n FROM campaigns GROUP BY state ORDER BY state')).rows;
    sections.campaigns = {
      ...await count(`SELECT (SELECT count(*)::int FROM campaigns) AS total,
        (SELECT count(*)::int FROM applications) AS applications,
        (SELECT count(*)::int FROM operations WHERE state='no_show') AS no_shows`),
      byState: Object.fromEntries(states.map(row => [row.state, row.n])),
      ...await count(`SELECT
        count(*) FILTER (WHERE state='pending')::int AS awaiting_review,
        count(*) FILTER (WHERE created_at>=$1)::int AS created_in_period FROM campaigns`, [since]),
      ...await count(`SELECT count(*)::int AS applications_in_period,
        count(*) FILTER (WHERE status='selected')::int AS selected_in_period FROM applications WHERE created_at>=$1`, [since]),
    };
  }
  if (can(actor, 'campaign.read') || can(actor, 'review.moderate')) {
    sections.reviews = await count(`SELECT
      (SELECT count(*)::int FROM reviews WHERE status='submitted') AS awaiting_moderation,
      (SELECT count(*)::int FROM review_decisions WHERE decision='approved' AND created_at>=$1) AS approved_in_period,
      (SELECT count(*)::int FROM review_decisions WHERE decision='changes' AND created_at>=$1) AS changes_in_period,
      (SELECT count(*)::int FROM applications a JOIN campaigns c ON c.id=a.campaign_id JOIN operations o ON o.application_id=a.id
        LEFT JOIN reviews r ON r.application_id=a.id WHERE a.status='selected' AND o.state='completed'
        AND c.state IN ('experiencing','reviewing','completed') AND c.review_due<$2 AND (r.id IS NULL OR r.status='changes')) AS overdue`,
      [since, now]);
  }
  if (can(actor, 'reviewer.read')) {
    sections.reviewers = await count(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE p.activity_restricted)::int AS restricted
      FROM account_roles r LEFT JOIN reviewer_profiles p ON p.account_id=r.account_id WHERE r.role='reviewer'`);
  }
  if (can(actor, 'business.read')) {
    sections.business = await count(`SELECT (SELECT count(*)::int FROM organizations) AS organizations,
      (SELECT count(*)::int FROM venues WHERE NOT verified) AS venues_unverified,
      (SELECT count(*)::int FROM venues WHERE verified AND NOT map_approved) AS venues_map_pending`);
  }
  if (can(actor, 'support.read')) {
    sections.support = await count(`SELECT
      (SELECT count(*)::int FROM reviewer_cases WHERE state IN ('received','checking','more_info')) AS reviewer_open,
      (SELECT count(*)::int FROM business_inquiries WHERE state IN ('received','checking','follow_up')) AS business_open,
      (SELECT count(*)::int FROM reviewer_cases WHERE created_at>=$1)
        + (SELECT count(*)::int FROM business_inquiries WHERE created_at>=$1) AS received_in_period`, [since]);
  }
  if (can(actor, 'stamp.read')) {
    sections.stamps = await count(`SELECT
      COALESCE(sum(amount) FILTER (WHERE review_id IS NOT NULL AND created_at>=$1),0)::int AS awarded_in_period,
      COALESCE(sum(amount) FILTER (WHERE review_id IS NULL AND created_at>=$1),0)::int AS other_movements_in_period,
      COALESCE(sum(amount),0)::int AS outstanding_balance FROM stamp_ledger`, [since]);
  }
  for (const extra of dashboardExtensions) await extra(tx, actor, sections, since, now);
  const recent = can(actor, 'audit.read') ? (await tx.query(`SELECT id,actor_id,action,target,created_at FROM audit_events
    ORDER BY created_at DESC,id LIMIT 10`)).rows : null;
  return { ...range, generatedAt: now, sections, recent };
}

// Later sub-phases register extra dashboard sections here (rewards, disputes, automation).
export const dashboardExtensions = [];
