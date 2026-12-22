# 주문 및 결제 계획

## Phase 10 구현 상태

아래는 초기 설계 기록이다. 현재 계약은 [주문](ORDER_SYSTEM.md), [상태 기계](PAYMENT_STATE_MACHINE.md), [공급자](PAYMENT_ARCHITECTURE.md), [환불](REFUND_POLICY_ENGINE.md)과 [대사](PAYMENT_RECONCILIATION.md)를 따른다. 격리된 Mock 승인과 복구까지 검증했다. 실제 상점 키·왕복·운영 결제·출시는 보류한다.

## 초기 설계 이력

## 범위

사업자 대상 체험단 모집 서비스를 초기 판매 모델로 제안한다. 주문은 승인된 사업자 조직이 상품 버전과 수량을 선택해 생성한다. 관리자는 가격과 모집 정원이 담긴 새 버전을 발행하고 서버는 주문 항목과 이용 조건 버전을 고정한다. 가격, 세금 처리, 부분 환불 기준, 캠페인 공급 시작 시점, 결제 수단 및 운영 키는 제품·회계·PG 계약 승인 이후 확정한다. 1차에서는 결제 호출·키 등록·배포를 수행하지 않는다.

## 호출 흐름과 정합성

1. 서버가 유효 상품·수량·사업자 권한을 확인해 주문과 결제 준비 데이터를 생성한다. 시스템의 고유 주문번호, KRW 총액, 결제 기한을 만든다. 프론트는 이 응답으로 PG 위젯을 열고 카드번호를 직접 취급하지 않는다.
2. 클라이언트 리턴은 인증 결과 알림으로 취급한다. 서버는 주문 소유권·미만료 상태·PG 주문번호·금액을 대조하고 승인 작업에 고정 멱등키를 할당한다. DB 트랜잭션 밖에서 서버 비밀키로 PG를 호출한다.
3. PG 승인 응답 또는 검증된 재조회 결과의 주문번호·거래 키·금액·상태를 대조한 뒤 주문 잠금 아래 결제 승인과 구매 권리 생성을 함께 기록한다. 동일 주문 승인/권리 생성은 한 번만 성공한다. 작업 성공 응답과 DB 저장 사이 장애는 PG 조회로 재개한다.
4. 타임아웃과 연결 끊김은 `unknown`/확인 중으로 둔다. 새 결제 시도는 기존 시도의 확정 실패·만료가 확인된 경우에만 허용한다. 새로고침·더블 클릭·웹훅과 콜백 경합은 동일 작업 키와 상태 검증으로 처리한다. 사용자에게는 즉시 조회와 처리 중 상태를 제공한다. [토스 승인·조회 API](https://docs.tosspayments.com/reference) · [멱등키 안내](https://docs.tosspayments.com/resources/faq)

| 모델 | 전이 예시 |
| --- | --- |
| 주문 | `pending_payment → paid → partially_refunded → refunded`; 미결제만 `expired/cancelled` |
| 결제 | `created → confirming → approved`; 결과 불확실 시 `unknown`에서 조회 후 `approved/failed/expired`로 확정; 승인 이후 부분/전액 취소 |
| 환불 | `requested → approved → processing → succeeded`; `rejected`, `failed`, `unknown`은 각각 정책 반려, 확정 실패, 대사 대기 |
| 구매 권리 | `available → assigned → consumed`; 취소·환불 시 `revoked/review_required`는 승인된 공급 정책에 따라 결정 |

## 웹훅·환불·대사

- 어댑터 계약은 `prepareCheckout`, `confirm`, `lookup`, `cancel`, `verifyWebhook`, `normalizeStatus`다. 제품별 공식 서명 규격에 맞춰 파싱 전 원문 바이트, 전송 시간과 서명으로 검증하고 PG별 공식 조회를 신뢰 기준으로 삼는다. 이벤트 ID가 없으면 검증된 전송 ID 및 거래·상태 기준의 별도 중복 제거 키를 적용한다. 동일 전송이 여러 번 와도 원장을 중복 갱신하지 않는다. 저장 성공 후 응답하고 비동기 재조회로 역순·중복을 처리한다. 운영에서 사용하지 않는 결제 수단은 해당 이벤트를 활성화하지 않는다. [토스 웹훅 이벤트·검증](https://docs.tosspayments.com/reference/using-api/webhook-events)
- 요청/승인자 분리와 사유, 현재 잔액/취소 가능 금액, 캠페인 이행 상태를 체크한다. 결제 행 잠금으로 환불 가능액을 예약한다. PG 작업은 같은 멱등키로 재조회·재시도하고 확정 성공만 취소 총액에 반영한다. 부분 환불과 총취소를 동일 모델로 추적하며 캠페인 중단, 공급 권리 회수, 구매자 통지는 별도 승인된 상태 전이로 기록한다. [토스 취소 API](https://docs.tosspayments.com/guides/v2/cancel-payment)
- 승인·취소 합계와 PG 거래 기록·정산 자료를 정기 대사한다. 누락 웹훅, 중복 요청, 과거 이벤트, 네트워크 장애, 이미 사용한 구매 권리 등은 정산 담당자 큐에 증거와 함께 남긴다. 환불 요청 사유와 감사 기록에서 카드·배송·인증 정보를 제거한다.
- 테스트 상점과 스테이징 주문으로 성공·실패·금액 불일치·재전송·위조·취소·장애 복구를 검증한다. 운영 키는 승인된 운영 배포에서만 주입하며 테스트 키·운영 키 교차 사용이 발견되면 기동을 막는다. [토스 테스트 환경](https://docs.tosspayments.com/resources/glossary/dev-center)
