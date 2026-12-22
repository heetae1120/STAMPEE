# STAMPY Phase 10 결과

2026-12-13 기준으로 회원 환경의 **격리된 시험 구매부터 공개, 환불, 실적 및 정산 대조까지** 구현했다. 운영 결제는 차단 상태다. 토스페이먼츠의 실제 시험 키를 사용한 승인·취소·웹훅 왕복과 최신 명세 대조가 남았다.

## A. 이전 개발 인수인계

로컬 `feature/phase-09-c-business-verification`의 `ab95196`에서 시작했다. 시작 당시 작업 트리는 깨끗했고 원격 main은 `f2952d9`였다. [09-C 보고서](PHASE_09_C_REPORT.md)의 기존 77건 결과와 실제 세션, MFA, 수동 검수, 문서 버전, 비공개 증빙, 감사 및 권한 검사를 이어받았다. 실제 사업자 외부 인증은 미검증이다.

09-A의 PostgreSQL, worker, 백업 및 PGlite 개발 환경, 09-B 로컬 GoTrue를 유지했다. 시작 당시 08.5 보고서가 없어 08 보고서와 현재 코드·회귀 테스트를 참조했고, 이후 [사후 검수 기록](PHASE_08_5_REPORT.md)을 보완했다. 기존 상품은 상담용이며 승인된 판매 가격과 PG 자격 정보가 없었다. 신규 DDL은 015~018이다.

## B. Phase 10-A 상품 및 가격

`/admin/commerce`에서 임의 상품 코드, 공급 범위, 활성·판매 기간, 가격, 수량·일수·채널 및 옵션을 버전으로 관리한다. [시험 가격](SERVICE_PRODUCT_POLICY.md)은 수동 등록만 허용한다. [서버 계산](PRODUCT_PRICING_MODEL.md)은 세금 포함·별도, 정수 반올림, 옵션과 [쿠폰](COUPON_POLICY.md)을 반영한다. 15분 견적에 상품·정책과 캠페인 기준을 고정하고 승인 전 재검증한다. 실제 가격과 세무 정책은 미확정이다.

## C. Phase 10-B 주문 및 결제

`/business/shop`에서 승인된 캠페인과 조건을 선택하고 `/business/orders`에서 주문 상태, 승인 및 공개 예약을 확인한다. [주문](ORDER_SYSTEM.md), [상태 전이](PAYMENT_STATE_MACHINE.md), [공급자 경계](PAYMENT_ARCHITECTURE.md), [알림](PAYMENT_WEBHOOK_POLICY.md), [모집 권리](CAMPAIGN_ENTITLEMENT_POLICY.md)를 분리했다.

모의 PG는 주문 DB와 별도 커밋으로 장애를 재현한다. 교착 문제를 재현하고 로그인 회원 행의 키를 변경하지 않는 잠금으로 수정했다. 승인과 공개는 독립적이다. 사업자 자격, 브랜드·매장, 검수, 적용 정책, 허용 범위와 예약 시각을 검사한다. 0원 주문에는 별도 권리가 발급된다.

Toss TEST는 SDK 결제 요청, 성공·실패 경로, 승인·조회·취소와 알림 수신 코드를 갖춘 상태다. 개발자 문서는 HTTP 403으로 열리지 않아 공식 예제와 전송 대역을 사용했다. 최신 계약 및 실제 왕복은 검증하지 않았다.

## D. Phase 10-C 환불·매출·정산

[검토 절차](REFUND_POLICY_ENGINE.md)에 따라 요청 잔액을 예약하고 별도 실행 권한, MFA와 검토 사유를 확인한다. 부분 취소와 잔액 취소는 PG의 전체 취소 이력 및 잔액이 맞아야 확정한다. 사용 후 취소는 참여자 보호 검토 대상으로 둔다. 미달 시 연장·추가 모집·신규 모집 중단 및 후속 지원 검토를 기록한다.

`/admin/orders`와 기존 업무함에 요청과 이상 상태를 연결했다. `/admin/finance`는 [기간 지표](REVENUE_METRIC_DEFINITIONS.md), [정산 누계 대사](PAYMENT_RECONCILIATION.md), 비용과 공헌이익을 구분한다. 증빙은 시험 영수증과 세무 상담 상태까지만 제공한다. 실제 세금계산서 발급·공식 정산 파일 변환·판매자별 지급 기능은 없다.

## E. 검증

[시험 결과와 명령, A~J 증빙](PAYMENT_TEST_REPORT.md) 및 [보안 점검](PAYMENT_SECURITY_REPORT.md)을 참조한다. 결제와 환불 직후 내부 저장 실패, 동시 쿠폰·승인·환불, 만료 경합, 타 조직 접근, 미승인 금액, PG 대사, 기존 참여자 보상을 검사했다. 개발 마감 시 91건이 통과했다. 이후 `5ca7ed2`에서 서로 다른 PostgreSQL 연결의 환불 충돌과 운영 결제 비활성 확인을 보강했다. [최종 재실행](PHASE_08_5_REPORT.md#재현과-결과)은 **93건 통과, 실패·건너뜀·취소 0건**이다. 이와 별개로 Docker 워커의 Chromium 시작 점검에서 namespace 생성 권한 오류를 재현했다. 호스트 PDF 검사는 통과했다. 실제 외부 환경은 이 검증에 포함하지 않았다.

## F. 실제 비용과 외부 활동

유료 가입, PG 계약, 실카드·이체·환불, 외부 회원 메일·문자·카카오 발송, 실제 증빙 수집, 운영 DB 변경 및 배포는 수행하지 않았다. 공식 문서 접근 시도, 공식 공개 예제·패키지 확인과 빌드 의존성 다운로드 외에 외부 PG 거래·정산 API는 호출하지 않았다. 결제와 계약으로 발생한 비용은 0원이다.

## G. 사용자 결정 필요 사항

- 실제 상품명, 모집 정원, 기본·최대 기간, 과금 단가, 부가세와 절사 기준
- 신청 미달 시 보완 범위, 귀책 판단, 환불 구간·비율·공제, 1인 운영자 승인 예외 여부
- 무료 첫 캠페인 대상과 쿠폰 복원, 중복 할인, 광고 표시와 실제 제공 가능한 노출 상품
- 결제수단, PG 계약 조건, 영수증·세금계산서 중복 방지, 선수금·매출 인식, 비용 귀속 기준

## H. 외부 서비스 등록

현재 등록할 서비스는 없다. 모든 설정값은 승인 후 서버의 보호된 환경 설정에 등록한다. 공개용 값만 허용된 브라우저 경로로 전달한다.

| 서비스와 등록 위치 | 계정·계약 및 변수 | 경로·시험·최종 조건 |
| --- | --- | --- |
| [토스페이먼츠](https://www.tosspayments.com/) 상점 및 [개발자센터](https://docs.tosspayments.com/) | 사업자 상점, 가맹 계약 및 서비스 심사. PAYMENT_PROVIDER, PAYMENT_MODE, PAYMENT_ENABLED, PAYMENT_TEST_APPROVED, TOSS_CLIENT_KEY, TOSS_SECRET_KEY, APP_BASE_URL | `/checkout/success`, `/checkout/fail`, `/api/v1/payments/webhook`. 승인·조회·취소·알림·정산 검증과 별도 운영 승인 |
| [Supabase](https://supabase.com/) 프로젝트 설정 | 운영 주체 계정과 독립 프로젝트, DB·Auth·비공개 저장소 계약. DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVER_SECRET_KEY, SESSION_SECRET, ENCRYPTION_KEY | 결제 콜백 없음. TLS, 이관·복원, 가입, 검수 파일 격리, 권한과 실제 세션 검증 |
| [Resend](https://resend.com/) 도메인과 API Keys | 도메인 소유자, DNS 검증, 발송 조건. EMAIL_PROVIDER, RESEND_API_KEY, EMAIL_FROM, AUTH_SEND_ENABLED | 결제 콜백 없음. 승인된 수신처로 인증 메일 검증 후 별도 활성화. 거래 알림은 현재 모의 기록만 생성 |
| [공공데이터포털](https://www.data.go.kr/) 사업자 상태 확인 | 필요 시 운영 주체가 서비스 이용 신청. BUSINESS_LOOKUP_PROVIDER, NTS_LOOKUP_ENABLED, NTS_SERVICE_KEY | 콜백 없음. 허가된 자료로 상태, 오류 및 수동 검토 대체 경로 검증. 상태 확인만으로 권리 발급 금지 |

[PG 설정 상세](TOSS_PAYMENTS_SETUP_GUIDE.md), [기존 선택 서비스 안내](EXTERNAL_SERVICE_SETUP_GUIDE.md)와 [운영 승인표](COMMERCIAL_ACTIVATION_CHECKLIST.md)에 심사·키 구분과 테스트 순서를 기록했다.

## I. Git 및 다음 단계

`feature/phase-10-commerce-payment` 로컬 브랜치에 단계별로 커밋했다. [진행 기록](PHASE_10_PROGRESS.md)과 `git log --oneline ab95196..HEAD`로 변경을 확인한다. 최초 마감 당시에는 로컬에만 43개 커밋이 있었다. 후속 동기화 대상은 09-A부터의 이력을 담은 이 작업 브랜치 하나다. 원격 반영 여부는 `git ls-remote origin refs/heads/feature/phase-10-commerce-payment`의 SHA와 `git rev-parse HEAD`를 대조해 확인한다. main 병합과 서비스 배포는 범위에서 제외한다.

**Phase 11 진입 판정은 CONDITIONAL_READY다.** 내부 필수 시험은 통과했으며 다음 단계의 설계·개발을 검토할 수 있다. 실제 상용 출시는 승인하지 않는다. 외부 시험 상점과 관리형 인프라에서 공급자 검증이 필요하고 PDF를 제공할 실행 환경도 확인해야 한다. Phase 11 개발은 별도 지시 전까지 시작하지 않는다.
