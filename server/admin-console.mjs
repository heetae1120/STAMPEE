import {releaseRoutes} from './release.mjs';
import {complianceAdmin} from './compliance/routes.mjs';
import { PERMISSIONS, requirePermission } from './admin-permissions.mjs';
import { dashboard } from './admin-dashboard.mjs';
import { assignees, inbox, updateWorkItem } from './admin-inbox.mjs';
import { requireThat } from './validation.mjs';
import {revealVoucher,markUsed} from './vouchers.mjs';
import { adjustStock, adminRewards, cancelOwnRedemption, catalog, decideRedemption, myRedemptions, redeem, saveRewardItem, stockHistory } from './rewards.mjs';
import { addSupportNote, adjustBalance, disputeDetail, disputeEvent, disputes, openDispute, stampAccounts, stampLedger, supportDetail, supportList } from './admin-operations.mjs';
import './admin-extensions.mjs';
import { adminAccounts, auditLog, changeRole, exportAudit, memberDirectory } from './admin-security.mjs';
import { automationOverview, runNow, updateRule } from './automation.mjs';
import { registerAdminAnalyticsRoutes } from './analytics/admin.mjs';
import { registerAdminReportRoutes } from './reports/reports.mjs';
import { entryDetail, listEntries, listSettings, publicContent, publishEntry, saveEntry, settingHistory, updateSetting } from './admin-content.mjs';

// Phase 06 admin console API. Each route declares the permission the HTTP guard checks before it runs;
// handlers check any narrower permission themselves.
export function registerAdminConsoleRoutes(route) {
  const admin = (method, pattern, permission, fn) => route(method, pattern, fn, true, permission);
  complianceAdmin(admin);
  releaseRoutes(admin);
  admin('GET', /^\/admin\/console\/session$/, 'dashboard.read', async ({ tx, actor }) => {
    requireThat(actor.role === 'admin', '운영자 권한이 필요해요.', 403, 'FORBIDDEN');
    const roles = (await tx.query('SELECT id,name,description FROM admin_roles WHERE id=ANY($1) ORDER BY sort_order', [actor.adminRoles])).rows;
    return { id: actor.id, nickname: actor.nickname, roles, permissions: actor.permissions,
      labels: Object.fromEntries(actor.permissions.map(p => [p, PERMISSIONS[p]])) };
  });
  admin('GET', /^\/admin\/console\/dashboard$/, 'dashboard.read', ({ tx, actor, query, now }) => {
    requirePermission(actor, 'dashboard.read');
    return dashboard(tx, actor, query, now);
  });
  admin('GET', /^\/admin\/console\/inbox$/, 'inbox.read', ({ tx, actor, query, now }) => inbox(tx, actor, query, now));
  admin('GET', /^\/admin\/console\/inbox\/assignees$/, 'inbox.read', ({ tx, actor, query }) => assignees(tx, actor, query));
  admin('PATCH', /^\/admin\/console\/inbox\/([a-z_]+)\/([^/]+)$/, 'inbox.assign',
    ({ tx, actor, m, b, now }) => updateWorkItem(tx, actor, m[1], decodeURIComponent(m[2]), b, now));

  // Reviewer reward endpoints (Phase 05 core used by the console).
  route('GET', /^\/reviewer\/rewards$/, ({ tx, actor, query }) => catalog(tx, actor, query.get('versioned')==='1'));
  route('POST', /^\/reviewer\/rewards\/([a-z0-9-]+)\/redeem$/, ({ tx, actor, m, b }) => redeem(tx, actor, m[1], b));
  route('GET', /^\/reviewer\/redemptions$/, ({ tx, actor, query }) => myRedemptions(tx, actor, query));
  route('POST', /^\/reviewer\/redemptions\/([^/]+)\/cancel$/, ({ tx, actor, m }) => cancelOwnRedemption(tx, actor, m[1]));
  route('POST', /^\/reviewer\/redemptions\/([^/]+)\/reveal$/, revealVoucher);
  admin('POST', /^\/admin\/console\/redemptions\/([^/]+)\/used$/, 'reward.fulfill', markUsed);
  // Stamps
  admin('GET', /^\/admin\/console\/stamps$/, 'stamp.read', ({ tx, actor, query }) => stampAccounts(tx, actor, query));
  admin('GET', /^\/admin\/console\/stamps\/([a-z0-9-]+)$/, 'stamp.read', ({ tx, actor, m }) => stampLedger(tx, actor, m[1]));
  admin('POST', /^\/admin\/console\/stamps\/adjust$/, 'stamp.adjust', ({ tx, actor, b }) => adjustBalance(tx, actor, b));
  // Rewards
  admin('GET', /^\/admin\/console\/rewards$/, 'reward.read', ({ tx, actor, query }) => adminRewards(tx, actor, query));
  admin('POST', /^\/admin\/console\/rewards$/, 'reward.manage', ({ tx, actor, b }) => saveRewardItem(tx, actor, b));
  admin('PATCH', /^\/admin\/console\/rewards\/([a-z0-9-]+)$/, 'reward.manage', ({ tx, actor, m, b }) => saveRewardItem(tx, actor, b, m[1]));
  admin('GET', /^\/admin\/console\/rewards\/([a-z0-9-]+)\/stock$/, 'reward.read', ({ tx, actor, m }) => stockHistory(tx, actor, m[1]));
  admin('POST', /^\/admin\/console\/rewards\/([a-z0-9-]+)\/stock$/, 'reward.inventory', ({ tx, actor, m, b }) => adjustStock(tx, actor, m[1], b));
  admin('POST', /^\/admin\/console\/redemptions\/([^/]+)\/(fulfilled|rejected)$/, 'reward.fulfill',
    ({ tx, actor, m, b }) => decideRedemption(tx, actor, m[1], m[2], b));
  // Support and disputes
  admin('GET', /^\/admin\/console\/support$/, 'support.read', ({ tx, actor, query }) => supportList(tx, actor, query));
  admin('GET', /^\/admin\/console\/support\/(reviewer_case|business_inquiry)\/([^/]+)$/, 'support.read', ({ tx, actor, m }) => supportDetail(tx, actor, m[1], m[2]));
  admin('POST', /^\/admin\/console\/support\/(reviewer_case|business_inquiry)\/([^/]+)\/notes$/, 'support.reply',
    ({ tx, actor, m, b }) => addSupportNote(tx, actor, m[1], m[2], b));
  admin('GET', /^\/admin\/console\/disputes$/, 'dispute.read', ({ tx, actor, query }) => disputes(tx, actor, query));
  admin('POST', /^\/admin\/console\/disputes$/, 'dispute.manage', ({ tx, actor, b }) => openDispute(tx, actor, b));
  admin('GET', /^\/admin\/console\/disputes\/([^/]+)$/, 'dispute.read', ({ tx, actor, m }) => disputeDetail(tx, actor, m[1]));
  admin('POST', /^\/admin\/console\/disputes\/([^/]+)\/events$/, 'dispute.manage', ({ tx, actor, m, b }) => disputeEvent(tx, actor, m[1], b));
  // CMS and settings
  route('GET', /^\/content$/, ({ tx, query, now }) => publicContent(tx, query, now), false);
  admin('GET', /^\/admin\/console\/content$/, 'cms.read', ({ tx, actor, query }) => listEntries(tx, actor, query));
  admin('POST', /^\/admin\/console\/content$/, 'cms.edit', ({ tx, actor, b }) => saveEntry(tx, actor, b));
  admin('GET', /^\/admin\/console\/content\/([^/]+)$/, 'cms.read', ({ tx, actor, m }) => entryDetail(tx, actor, m[1]));
  admin('PATCH', /^\/admin\/console\/content\/([^/]+)$/, 'cms.edit', ({ tx, actor, m, b }) => saveEntry(tx, actor, b, m[1]));
  admin('POST', /^\/admin\/console\/content\/([^/]+)\/(publish|unpublish|archive)$/, 'cms.publish',
    ({ tx, actor, m, b }) => publishEntry(tx, actor, m[1], m[2], b));
  admin('GET', /^\/admin\/console\/settings$/, 'settings.read', ({ tx, actor }) => listSettings(tx, actor));
  admin('GET', /^\/admin\/console\/settings\/([a-z_.]+)\/history$/, 'settings.read', ({ tx, actor, m }) => settingHistory(tx, actor, m[1]));
  admin('PATCH', /^\/admin\/console\/settings\/([a-z_.]+)$/, 'settings.manage', ({ tx, actor, m, b }) => updateSetting(tx, actor, m[1], b));
  // Permissions and audit
  // The privacy route also enforces recent MFA and audits denied reads.
  admin('GET', /^\/admin\/console\/privacy\/members$/, 'privacy.manage', memberDirectory);
  admin('GET', /^\/admin\/console\/admins$/, 'admin.permission.read', ({ tx, actor }) => adminAccounts(tx, actor));
  admin('POST', /^\/admin\/console\/admins\/([a-z0-9-]+)\/roles$/, 'admin.permission.manage', ({ tx, actor, m, b }) => changeRole(tx, actor, m[1], b));
  admin('GET', /^\/admin\/console\/audit$/, 'audit.read', ({ tx, actor, query }) => auditLog(tx, actor, query));
  admin('GET', /^\/admin\/console\/audit\/export$/, 'audit.export', ({ tx, actor, query, now }) => exportAudit(tx, actor, query, now));

  admin('GET', /^\/admin\/console\/automation$/, 'automation.read', ({ tx, actor }) => automationOverview(tx, actor));
  admin('POST', /^\/admin\/console\/automation\/run$/, 'automation.run', ({ tx, actor, now }) => runNow(tx, actor, now));
  registerAdminAnalyticsRoutes(admin);
  registerAdminReportRoutes(admin);
  admin('PATCH', /^\/admin\/console\/automation\/([a-z0-9-]+)$/, 'automation.manage', ({ tx, actor, m, b }) => updateRule(tx, actor, m[1], b));
}
