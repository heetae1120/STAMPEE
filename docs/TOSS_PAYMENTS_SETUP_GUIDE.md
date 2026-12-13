# 토스페이먼츠 등록과 시험 가이드

## 11.5 전송 잠금

[명세 대조](TOSS_API_CONTRACT_REVIEW.md)와 [서명 정책](PAYMENT_WEBHOOK_POLICY.md)이 우선한다. 아래 표는 추후 staging 등록에 필요한 조건이다. 현재는 모든 환경의 외부 PG 전송이 잠겨 있다. TOSS_MID와 상점별 TOSS_WEBHOOK_SECRET를 별도 비밀 저장소에 두며 이전 키는 TOSS_WEBHOOK_SECRET_PREVIOUS에 회전 기간만 보관한다. 실제 발급 위치·주문 상품의 서명 지원·검증 예제는 개발자센터와 계약 담당자에게 확인해야 한다. 일반 Secret Key로 대신하지 않는다.

2026-12-13 현재 계약·심사·외부 키·실제 PG 왕복·운영 승인은 없다. [공식 사이트](https://www.tosspayments.com/)와 [개발자센터](https://docs.tosspayments.com/)에서 현재 계약 상품과 요건을 재확인한다.

## 근거와 확인 한계

이 환경에서 [API 레퍼런스](https://docs.tosspayments.com/reference), 결제창 및 웹훅 문서 접속은 HTTP 403으로 차단되었다. [공식 샘플](https://github.com/tosspayments/tosspayments-sample/tree/d3011d48e736ec2be3d80f36dedbcc79a72c21b8/express-react)의 SDK v2 결제창, 서버 승인 요청 및 Basic 인증 예제를 확인했다. REST 조회, 취소, 멱등 헤더, 이벤트, 결제·취소 응답 필드, 영수증 호스트와 CSP는 최신 공식 명세 및 실제 시험 응답과 다시 대조해야 한다.

## 가맹점 신청과 심사

1. 사업자 대표 또는 위임받은 담당자 계정으로 공식 사이트에서 온라인 결제 도입 상담·신청을 시작한다. 사업자등록, 대표·담당자 권한, 정산 계좌 증빙, 해당되는 신고 자료와 서비스 주소를 공급자 요구에 맞춰 준비한다. 이 저장소에 자료를 올리지 않는다.
2. 모집 서비스 내용, 가격과 세금, 실제 구매 경로, 제공 시점, 모집 미달·취소·환불 조건, 고객센터, 사업자 표시, 약관 및 개인정보 문서를 심사 가능한 상태로 준비한다.
3. 가입비, 연 관리비, 수수료, 정산 주기, 이용 한도, 결제수단과 심사 요건은 최신 공식 안내와 서면 계약에 따른다. 일반 카드와 지원되는 간편결제를 우선 검토한다. 현재 코드는 CARD 시험 경로다.
4. 계약·심사 후 개발자센터에서 해당 상점과 결제창 상품에 맞는 키를 구분해 발급받는다. 테스트 Client Key, 테스트 Secret Key만 격리 staging에 사용한다. 운영 Client Key와 운영 Secret Key는 별도 관리하며 이 버전에 주입하지 않는다.

## 설정 위치

서버와 worker의 배포 비밀 저장소에 아래 이름을 등록한다. 저장소의 .env.example은 이름 확인용이다. 기본값은 비활성이다. 결제 준비 응답에 공개용 시험 Client Key만 내려간다. 클라이언트 번들에 Secret을 넣지 않는다.

| 이름 | 격리 시험용 설정 |
| --- | --- |
| APP_ENV, APP_BASE_URL | staging, 승인된 HTTPS origin. 경로나 끝 슬래시를 넣지 않는다 |
| PAYMENT_PROVIDER, PAYMENT_MODE | toss, TEST |
| TOSS_CLIENT_KEY, TOSS_SECRET_KEY | 동일 시험 상점의 test_ck_ 및 test_sk_ 계열 |
| PAYMENT_ENABLED, PAYMENT_TEST_APPROVED | 외부 시험 승인을 받은 후에만 둘 다 true |
| DATABASE_URL 및 인증·저장소 | [환경 문서](ENVIRONMENT_VARIABLES.md)의 독립 staging DB, TLS, 인증 및 비공개 증빙 조건 |

`APP_BASE_URL`에 아래 경로를 붙인다. 독립 리다이렉트 주소 환경변수는 받지 않는다.

| 종류 | 경로 | 위치 |
| --- | --- | --- |
| 성공 | `/checkout/success` | SDK 요청의 successUrl. 로그인 소유자가 서버 승인 확인을 실행 |
| 실패 | `/checkout/fail` | SDK 요청의 failUrl. 결제 확정이나 강제 실패를 기록하지 않음 |
| 알림 | `/api/v1/payments/webhook` | 계약 및 시험 승인 후 개발자센터의 해당 상점 웹훅 설정에 HTTPS POST 주소와 지원 이벤트 등록 |

## 별도 승인 후 수행할 시험

- 진단 화면에서 TEST와 시험 키 등록 상태를 확인한다. 키 존재는 왕복 성공 증거가 아니다.
- 합성 조직과 캠페인의 승인, 확정 견적, 주문, 시험 결제창, callback, 서버 승인과 주문 조회를 대조한다. 공급자 지정 시험 수단만 사용한다.
- 성공·실패·창 닫기, 재전송, 중복 알림, 취소 후 알림, 통신 중단을 검증한다. 승인 전 주문에 권리가 발급되지 않아야 한다.
- 전액 취소와 부분 취소 후 나머지 취소를 각각 실행한다. 거래별 참조, 잔액, 권리 및 기존 참여자 보호를 대조한다.
- 상점 관리자 정산 자료와 수수료·취소·예정액·확인액을 일자별 대조한다. [내부 누계 형식](PAYMENT_RECONCILIATION.md)은 공식 파일의 변환 설계가 필요하다.
- 장애 시 신규 청구를 멈추고 기존 작업 키를 유지한다. 관리 화면에서 조회하고, 외부 거래 내역과 대조한 뒤 권한 있는 담당자가 자료를 정정한다. 비밀·카드·거래 키 원문을 티켓에 복사하지 않는다.

[운영 승인표](COMMERCIAL_ACTIVATION_CHECKLIST.md)를 모두 충족한 뒤 별도 릴리스와 명시적 승인이 필요하다. 이 버전에 운영 결제 전환 스위치는 없다.
