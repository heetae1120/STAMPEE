# 모집 서비스 판매 구조

STAMPY가 직접 판매하는 B2B 모집 1건을 주문 1건과 연결한다. 리뷰어의 무료 활동과 스탬프 교환, 사업자의 자체 원가, PG가 STAMPY에 입금하는 정산은 각각 별도 기록이다.

| 단계 | 서버 모듈 | 기록과 신뢰 경계 |
| --- | --- | --- |
| 검수 | auth, compliance, campaigns | 이메일 인증, 유효한 조직 소유자, 검증된 사업자, 브랜드 및 방문 매장, 검토 항목 및 채널 |
| 구성 | commerce/catalog, pricing | 015 버전·견적. 기존 상담 계산기의 수량 함수를 재사용한다 |
| 주문 | commerce/orders | 016 주문, 쿠폰 점유, 이벤트, 권리, 결제, 알림 수신 및 대사 업무 |
| 승인 | commerce/payments, gateway | DB에 의도를 커밋하고 서버에서 PG를 호출한다. 그 후 결과를 재검증해 원자적으로 반영한다 |
| 공개 | commerce/publication | 별도 예약 요청과 시작 시점 검사. 신규 신청에도 사용된 권리가 필요하다 |
| 사후 관리 | commerce/refunds | 017 요청 원본, 잔액 예약, 취소 거래 검증, 미달 대응 및 증빙 상담 |
| 실적 | commerce/finance | 018 누적 정산 자료, 귀속 원가 및 Phase 07 기간 계산 |

[주문](ORDER_SYSTEM.md) → [승인](PAYMENT_ARCHITECTURE.md) → [공개](CAMPAIGN_ENTITLEMENT_POLICY.md) → [환불](REFUND_POLICY_ENGINE.md) → [대사](PAYMENT_RECONCILIATION.md) 순서로 확인한다.

## 로컬 재현

1. [회원 인증 테스트](AUTH_TEST_REPORT.md)의 격리된 GoTrue와 PostgreSQL을 준비한다. 비밀 파일을 저장소에 추가하지 않는다.
2. `node --env-file=.stampy-local/auth.env scripts/migrate.mjs`, `npm run auth:start`를 사용한다. 이 시작점만 시험 DB에 로컬 Mock 기본값을 제공한다. 명시적 비활성 값이 우선한다.
3. MFA 확인을 마친 SUPER_ADMIN으로 `/admin/commerce`에서 시험 상품을 등록한다. 사전 등록을 생략하면 상품은 비어 있다.
4. 합성 자료로 수동 검수를 거쳐 `/business/shop`, `/business/orders`, `/admin/orders`, `/admin/finance`를 사용한다.
5. 별도 worker에는 같은 격리 DB와 `PAYMENT_PROVIDER=mock PAYMENT_MODE=MOCK PAYMENT_ENABLED=true`를 지정한다. 웹 요청도 모집 시각을 반영한다. 지연 알림 재시도와 무인 복구에는 worker가 필요하다.

공개 데모와 Phase 02 계정 선택 모드에는 회원 주문 API를 열지 않는다. 외부 운영은 [활성화 승인표](COMMERCIAL_ACTIVATION_CHECKLIST.md)의 별도 검토 대상이다.
