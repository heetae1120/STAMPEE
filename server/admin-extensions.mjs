import { rewardConfig } from './rewards.mjs';
import { can } from './admin-permissions.mjs';
import { dashboardExtensions } from './admin-dashboard.mjs';
import { inboxSources } from './admin-inbox.mjs';

// 06-C additions to the inbox and dashboard. Kept separate so the core modules stay unaware of rewards.
inboxSources.push(
  { kind: 'reward_redemption', permission: 'reward.fulfill', label: '리워드 교환', sql: `
    SELECT r.id::text AS target, r.item_name AS title, u.nickname||' · 스탬프 '||r.cost AS detail, r.created_at AS since,
      '/admin/rewards?status=all&id='||r.id AS link
    FROM reward_redemptions r JOIN accounts u ON u.id=r.account_id WHERE r.status='requested'` },
  { kind: 'dispute', permission: 'dispute.manage', label: '분쟁', sql: `
    SELECT d.id::text AS target, left(d.summary,80) AS title, d.kind||' · '||d.state AS detail, d.created_at AS since,
      '/admin/support?dispute='||d.id AS link
    FROM disputes d WHERE d.state IN ('open','investigating')` },
);

dashboardExtensions.push(async (tx, actor, sections, since) => {
  if (can(actor, 'reward.read')) {
    const threshold = await rewardConfig.lowStock(tx);
    sections.rewards = (await tx.query(`SELECT
      (SELECT count(*)::int FROM reward_redemptions WHERE status='requested') AS requested,
      (SELECT count(*)::int FROM reward_redemptions WHERE status='fulfilled' AND updated_at>=$1) AS fulfilled_in_period,
      (SELECT count(*)::int FROM reward_redemptions WHERE status IN ('cancelled','rejected') AND updated_at>=$1) AS cancelled_in_period,
      (SELECT count(*)::int FROM reward_items WHERE active AND stock<=$2) AS low_stock`, [since, threshold])).rows[0];
  }
  if (can(actor, 'dispute.read')) {
    sections.disputes = (await tx.query(`SELECT count(*) FILTER (WHERE state IN ('open','investigating'))::int AS open,
      count(*) FILTER (WHERE state IN ('resolved','dismissed') AND resolved_at>=$1)::int AS resolved_in_period FROM disputes`, [since])).rows[0];
  }
});
