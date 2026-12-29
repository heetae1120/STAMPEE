import { requireThat } from './validation.mjs';

// Every permission an admin role may hold. Roles in the database are checked against this list in tests.
export const PERMISSIONS = {
  'commerce.manage':'모집 상품과 할인·환불 기준 관리','finance.read':'주문과 결제 실적','finance.reconcile':'PG 대사',
  'refund.review':'환불 심사','refund.execute':'취소 실행','finance.cost':'공헌이익·원가 관리',
  'verification.review':'사업자 인증 검수','evidence.read':'제출 증빙 열람','privacy.manage':'개인정보 요청 관리',
  'policy.manage':'정책 초안 작성','policy.publish':'정책 승인 및 게시','retention.manage':'보존 정책 관리',
  'dashboard.read': '운영 대시보드 보기',
  'inbox.read': '작업함 보기', 'inbox.assign': '작업 배정·상태 변경',
  'campaign.read': '캠페인 보기', 'campaign.manage': '캠페인 작성·검토·상태 변경', 'campaign.operate': '선정·체험 진행',
  'review.moderate': '리뷰 검수',
  'reviewer.read': '리뷰어 보기', 'reviewer.restrict': '리뷰어 신청 제한·예외', 'reviewer.policy': '리뷰어 등급·추천 기준 편집',
  'business.read': '사업자·매장 보기', 'business.verify': '매장 검증·지도 노출', 'business.product': '서비스 상품 편집',
  'stamp.read': '스탬프 원장 보기', 'stamp.adjust': '스탬프 보정',
  'reward.read': '리워드 보기', 'reward.manage': '리워드 상품 편집', 'reward.inventory': '리워드 재고 조정', 'reward.fulfill': '교환 처리·취소',
  'support.read': '문의 보기', 'support.reply': '문의 답변',
  'dispute.read': '분쟁 보기', 'dispute.manage': '분쟁 접수·조사', 'dispute.resolve': '분쟁 종결',
  'cms.read': '콘텐츠 보기', 'cms.edit': '콘텐츠 작성', 'cms.publish': '콘텐츠 게시',
  'settings.read': '운영 설정 보기', 'settings.manage': '운영 설정 변경',
  'announcement.send': '리뷰어 공지 발송',
  'audit.read': '감사 로그 보기', 'audit.export': '감사 로그 내보내기',
  'admin.permission.read': '관리자 권한 보기', 'admin.permission.manage': '관리자 권한 부여·회수',
  'automation.read': '자동화 보기', 'automation.manage': '자동화 규칙 편집', 'automation.run': '자동화 수동 실행',
  'analytics.read': '분석 센터 보기', 'analytics.export': '분석 CSV 내보내기', 'cost.read': '내부 비용·예산 보기',
  'cost.manage': '내부 비용·예산 등록', 'report.read': '사업자 결과 보고서 이력 보기',
};

export async function loadAdminAccess(tx, accountId) {
  const rows = (await tx.query(`SELECT r.id, r.permissions FROM admin_role_assignments a
    JOIN admin_roles r ON r.id=a.role_id WHERE a.account_id=$1 ORDER BY r.sort_order`, [accountId])).rows;
  const permissions = [...new Set(rows.flatMap(row => row.permissions))].filter(p => p in PERMISSIONS).sort();
  return { adminRoles: rows.map(row => row.id), permissions };
}
export function can(actor, permission) {
  return actor?.role === 'admin' && Array.isArray(actor.permissions) && actor.permissions.includes(permission);
}
export function requirePermission(actor, permission) {
  requireThat(actor?.role === 'admin', '운영자 권한이 필요해요.', 403, 'FORBIDDEN');
  requireThat(can(actor, permission), '이 작업을 할 권한이 없어요. (' + permission + ')', 403, 'PERMISSION_DENIED');
}

// Permissions for routes that existed before Phase 06. Admin requests to /admin, /manage and /business
// must resolve to a permission here or on the route itself; anything unmapped is refused (fail closed).
const id = '[^/]+';
const legacy = [
  ['GET', `^/manage/campaigns(?:/${id}(?:/report)?)?$`, 'campaign.read'],
  ['POST', '^/manage/campaigns$', 'campaign.manage'],
  ['PATCH', `^/manage/campaigns/${id}$`, 'campaign.manage'],
  ['POST', `^/manage/campaigns/${id}/state$`, 'campaign.manage'],
  ['POST', `^/manage/campaigns/${id}/selection$`, 'campaign.operate'],
  ['POST', `^/manage/applications/${id}/(?:note|experience)$`, 'campaign.operate'],
  ['POST', `^/admin/reviews/${id}/decision$`, 'review.moderate'],
  ['POST', '^/admin/stamps/adjust$', 'stamp.adjust'],
  ['GET', '^/admin/overview$', 'dashboard.read'],
  ['GET', `^/business/campaigns/${id}(?:/content-export)?$`, 'campaign.read'],
  ['GET', `^/business/reports/${id}$`, 'campaign.read'],
  ['GET', '^/admin/business-directory$', 'business.read'],
  ['POST', `^/admin/business-venues/${id}/verification$`, 'business.verify'],
  ['GET', `^/admin/service-products(?:/${id}/versions)?$`, 'business.read'],
  ['PATCH', `^/admin/service-products/${id}$`, 'business.product'],
  ['GET', '^/admin/business-inquiries$', 'support.read'],
  ['POST', `^/admin/business-inquiries/${id}/reply$`, 'support.reply'],
  ['POST', '^/admin/reviewer-announcements$', 'announcement.send'],
  ['GET', '^/admin/reviewer-premier$', 'reviewer.policy'],
  ['PATCH', `^/admin/reviewer-premier/${id}$`, 'reviewer.policy'],
  ['GET', '^/admin/reviewer-(?:directory|policy)$', 'reviewer.read'],
  ['PATCH', `^/admin/reviewer-policy/${id}/${id}$`, 'reviewer.policy'],
  ['PATCH', `^/admin/reviewers/${id}/restriction$`, 'reviewer.restrict'],
  ['PATCH', `^/admin/reviewer-applications/${id}/exception$`, 'reviewer.restrict'],
  ['GET', '^/admin/reviewer-support$', 'support.read'],
  ['POST', `^/admin/reviewer-support/${id}/reply$`, 'support.reply'],
].map(([method, pattern, permission]) => ({ method, pattern: new RegExp(pattern), permission }));

export function legacyPermission(method, path) {
  return legacy.find(rule => rule.method === method && rule.pattern.test(path))?.permission;
}
export const guardedPath = /^\/(admin|manage|business)\//;
