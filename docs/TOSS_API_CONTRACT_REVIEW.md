# 토스페이먼츠 계약 대조 · Phase 13

## Phase 13 재조사 · 2026-12-14

- [공식 샘플 고정본](https://github.com/tosspayments/tosspayments-sample/tree/d3011d48e736ec2be3d80f36dedbcc79a72c21b8)을 직접 내려받아 express-javascript 소스를 읽었다. 문서 사이트의 [참조](https://docs.tosspayments.com/reference), [웹훅 이벤트](https://docs.tosspayments.com/reference/using-api/webhook-events), [홈](https://docs.tosspayments.com/)은 이 환경에서 HTTP 403으로 확인되지 않았다. 공식 샘플 커밋이 계약 중인 상품의 최신 명세라는 보장은 없다.
- [결제창 코드](https://github.com/tosspayments/tosspayments-sample/blob/d3011d48e736ec2be3d80f36dedbcc79a72c21b8/express-javascript/public/payment/checkout.html#L80-L115)의 v2 표준 결제창 CARD, payment(customerKey), KRW amount, orderId·orderName, successUrl·failUrl을 대조했다. 기존 문자열 ANONYMOUS 대신 서버에서 회원별·환경별 HMAC 키를 만든다. 이 키의 유지 기간과 키 교체 정책은 확정해야 한다. 콜백은 결과 표시와 서버 승인 요청만 담당한다.
- [서버 코드](https://github.com/tosspayments/tosspayments-sample/blob/d3011d48e736ec2be3d80f36dedbcc79a72c21b8/express-javascript/server.js#L17-L60)의 비밀키 뒤 구분 문자를 포함한 Basic 인증과 /v1/payments/confirm의 세 필드를 대조했다. STAMPY는 원주문 가격·구매자·조직·캠페인·만료를 다시 검사한다.
- 주문/결제키 조회, 취소, 멱등키 범위·보존 시간, 승인 가능 시간, 부분 취소별 거래번호, 오류·영수증, 웹훅 서명·재전송, 정산 파일과 수수료·지급일은 아래 내부 가정과 실제 계약을 추가 비교한다. 원본 상점 정산 API 수집은 미구현이다. 현재 누적 JSON 입력, 승인·취소·예정·실입금·차이 대조만 검증했다.
- `npm run test:payment-contract` 7건 통과. 합성 live 형식과 .invalid 도메인을 쓰는 검증용 함수는 요청 구조만 전달받으며 실거래 권한 집합에 들어가지 않는다. 실제 배포 경로는 승인 증거가 없으면 OFF다. PG 통신 0건. P1-02-A, P1-02-B 모두 열려 있다.

### 이전 11.5 기술 기준

2026-12-14 KST. P1-02-A는 부분 검증이다. 테스트 상점 통신과 운영 전송을 차단했다. P1-02-B는 미실행이다.

## 확인한 근거

[레퍼런스](https://docs.tosspayments.com/reference), [이벤트](https://docs.tosspayments.com/reference/using-api/webhook-events), [연결](https://docs.tosspayments.com/guides/v2/webhook), [보안](https://docs.tosspayments.com/reference/using-api/security-trust), [체크리스트](https://docs.tosspayments.com/reference/using-api/security-checklist), [FAQ](https://docs.tosspayments.com/resources/faq)는 이 환경에서 재시도해도 HTTP 403이었다. [공개 샘플](https://github.com/tosspayments/tosspayments-sample/tree/d3011d48e736ec2be3d80f36dedbcc79a72c21b8)의 express-react 예제와 의뢰서 14~19절을 참고했다. 샘플의 승인 흐름만으로 알림 서명이나 계약 조건을 확정할 수 없다.

|대조 항목|소스와 로컬 증거|실제 사용 전 확인|
|---|---|---|
|SDK·고객|app/commerce/Orders.tsx에서 v2/standard, ANONYMOUS, KRW, 서버 주문번호·총액 사용. Mock은 SDK를 열지 않는다|일반 결제창 상품, 고객 키 허용값, CSP, 브라우저, 결제수단|
|주문·복귀|orders.mjs가 ST_와 UUID를 결합. /checkout/success, /checkout/fail은 같은 HTTPS origin. 로그인 소유자·금액·주문·키 다시 검증|허용 문자와 길이, 복귀 파라미터, URL 로그 마스킹, 창 종료, 승인 가능 기한|
|승인|gateway.mjs에서 Basic 인증, POST /v1/payments/confirm, orderId/paymentKey/amount. 작업 ID 고정|인증 후 승인 제한 시간과 내부 견적 유효기간은 별도. 지연 승인과 만료 응답 대조|
|거래 조회|GET /v1/payments/orders/{orderId}, GET /v1/payments/{paymentKey}. 전자는 복구에 사용하고 후자는 어댑터 시험만 실행|MID 필드 mId, 거래·통화·잔액·금액·승인시각 및 취소 내역 검증|
|상태|DONE, CANCELED, PARTIAL_CANCELED, ABORTED, EXPIRED를 내부 상태로 정규화. 나머지와 모호한 응답은 미확정 유지|지급 수단별 READY, IN_PROGRESS, 가상계좌 입금·취소 등 별도 계약 전 비활성|
|실패·재시도|요청 10초 제한, redirect 금지. HTTP 오류·시간초과는 unknown. 처리 중이면 주문 조회 우선. 거래별 Idempotency-Key 재사용|공식 오류 코드별 영구 실패·재조회·재시도 분류, 키 유효기간과 보관 정책|
|영수증|HTTPS dashboard.tosspayments.com 및 receipt.tosspayments.com만 허용. 자격증명·비표준 포트 제외|계약별 실제 호스트, 다운로드 권한, 증빙 범위|
|전액·부분|POST /v1/payments/{paymentKey}/cancel, cancelAmount/cancelReason, 환불 UUID. 서버에서 잔액 예약·중복 방지. Mock에서 부분·추가·전액·유실 복구|결제수단별 부분 취소, 세금·은행 계좌 필드, transactionKey, 수수료|
|알림|[수신 정책](PAYMENT_WEBHOOK_POLICY.md), 원문 검증 후 DB 저장 및 워커 조회|정확한 서명 바이트·구문·키·대상 이벤트·시간대·재전송 SLA와 실제 서명 벡터|
|정산|finance.mjs에서 담당자가 정산 자료를 입력해 승인·취소·수수료·예정액·실수령을 대조|상점 파일 열·부호·기준일·부가세 대조. 정산 자동 동기화 미구현|
|환경|config.mjs가 환경에 맞지 않는 키 거부. 서버 어댑터는 주입한 시험 함수만 허용. 운영 OFF|상점별 test/live 분리, 등록·회전·철회, 별도 심사와 전환 코드 리뷰|

## 재현과 해제 기준

`node --env-file=.stampy-local/auth.env --test tests/rc-webhook.test.mjs tests/payment-gateway.test.mjs` 5건 통과. 그중 신규 3건이다. 서명·부정 요청 및 복수 키, 실제 HTTP 원문과 재전송 중복·역순·승인 전 힌트, 가짜 TEST transport의 경로·MID·금액·멱등성·실패를 검증했다. `tests/auth-commerce.test.mjs`와 브라우저의 결제·환불은 격리 Mock이다.

A를 닫으려면 문서 버전, 대상 상품, 키 발급 위치와 공급자 예제 서명을 확인하고 코드·거부 시험을 일치시켜야 한다. 이후 승인받은 staging의 전송만 별도 변경한다. B는 계약 상점 시험 키로 승인, 조회, 취소, 실제 웹훅과 정산 원본까지 대사한 후에만 닫는다. 운영 차단은 이 과정에서도 유지한다.
