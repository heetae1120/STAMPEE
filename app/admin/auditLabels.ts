// Korean names for audit-log action codes (Phase 08). The code stays visible next to the name in the audit
// table, so filters and exports still match; unknown codes fall back to the code itself, never a guess.
const labels: Record<string, string> = {
  'campaign.create': '캠페인 등록', 'campaign.edit': '캠페인 수정', 'campaign.state': '캠페인 상태 변경', 'campaign.clone': '캠페인 복제',
  'campaign.cost': '캠페인 비용 기록',
  'application.apply': '체험단 신청', 'application.cancel': '신청 취소', 'application.candidates': '선정 후보 제출',
  'application.decision': '선정 처리', 'application.note': '신청 메모',
  'experience.state': '체험 진행 변경', 'experience.schedule_request': '일정 변경 요청', 'experience.shipping_info': '배송 정보 입력',
  'review.submit': '리뷰 제출', 'review.decision': '리뷰 검수',
  'reviewer.exception': '리뷰어 예외 처리', 'reviewer.policy': '리뷰어 정책 변경', 'reviewer.restriction': '리뷰어 제한', 'reviewer.support': '리뷰어 문의 처리',
  'reviewer.notifications': '리뷰어 알림 수신 설정', 'voucher.view': '쿠폰 번호 확인', 'voucher.used': '쿠폰 사용 확인',
  'stamp.adjust': '스탬프 운영 보정', 'venue.verify': '매장 검증',
  'reward.item.create': '리워드 상품 등록', 'reward.item.update': '리워드 상품 수정', 'reward.stock': '리워드 재고 조정',
  'reward.redeem': '리워드 교환 신청', 'reward.fulfilled': '리워드 지급 완료', 'reward.rejected': '리워드 교환 반려', 'reward.cancelled': '리워드 교환 취소',
  'cms.create': '콘텐츠 작성', 'cms.update': '콘텐츠 수정', 'cms.publish': '콘텐츠 게시', 'cms.unpublish': '콘텐츠 게시 중단', 'cms.archive': '콘텐츠 보관',
  'dispute.open': '분쟁 접수', 'dispute.note': '분쟁 메모', 'dispute.state': '분쟁 상태 변경', 'dispute.assign': '분쟁 담당자 변경',
  'support.note': '고객지원 메모', 'inbox.update': '작업함 처리',
  'beta.allow': '제한 가입 허용', 'beta.revoke': '제한 가입 철회', 'beta.signup': '제한 가입 신청',
  'operations.stop': '신규 접수 일괄 중지',
  'settings.update': '운영 설정 변경', 'automation.rule': '자동화 규칙 변경', 'automation.run': '자동화 실행',
  'admin.role.grant': '관리자 역할 부여', 'admin.role.revoke': '관리자 역할 회수',
  'cost.budget': '예산 기록', 'cost.record': '비용 기록',
  'analytics.export': '분석 내보내기', 'audit.export': '감사 로그 내보내기', 'report.generate': '보고서 생성', 'report.download': '보고서 다운로드',
};

export const auditLabel = (code: string) => labels[code] ?? code;
export const hasAuditLabel = (code: string) => code in labels;
