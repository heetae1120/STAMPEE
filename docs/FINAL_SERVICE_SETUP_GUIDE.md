# STAMPY 외부 서비스 등록과 검증 안내서

## Phase 13 업데이트

[등록 관리표](EXTERNAL_SERVICES_FINAL_REGISTER.md)의 담당자가 각 서비스의 조직 소유권, 이중 인증, 비용 상한과 해지 방법을 확인한다. staging과 운영의 프로젝트·URL·키를 분리한다. 준비가 끝난 항목만 [승인 순서](PRODUCTION_ACTIVATION_GUIDE.md)에 따라 코드 검토를 요청한다. 이전 문서의 키 등록만으로 외부 발송·PG가 켜지지 않는다. 신규 작업자 설정은 [환경 변수](ENVIRONMENT_VARIABLES.md)를 따른다. 아래 11.5 설명 중 기존 거래메일 보류와 PDF 잠금 상태는 [알림](TRANSACTION_NOTIFICATION_GUIDE.md) 및 [PDF](PDF_WORKER_VALIDATION.md) 내용으로 갱신했다.

## 11.5 적용 순서

[서비스 19종 등록표와 18단계 순서](EXTERNAL_SERVICES_FINAL_REGISTER.md)에서 최소 구성을 선택한다. 호스트 후보는 한 조합만 선택한다. 초기비·월비·무료 플랜 상업 이용 조건은 계약 확인 필요다. 가입과 결제 전에 [운영 전환 코드](PRODUCTION_ACTIVATION_GAPS.md)와 [관리자 매뉴얼](OWNER_INITIAL_SETUP_GUIDE.md)을 확인한다.

- `npm run diagnose`는 로컬 DB만 조회한다. hosted의 EXTERNAL_NOT_PROBED는 미접속 상태다. staging도 키 등록만으로 외부 인증, 증빙, 발송, 사업자 조회, PG가 열리지 않는다.
- 웹은 web, 워커는 worker-paged 이미지를 우선 검토한다. 기존 Chromium worker의 namespace 문제는 미해결이다.
- 결제는 [계약 대조표](TOSS_API_CONTRACT_REVIEW.md)와 [서명 정책](PAYMENT_WEBHOOK_POLICY.md)을 먼저 확인한다. 상점 MID와 웹훅 전용 키를 별도 관리한다. 실제 시험은 승인 코드 변경 이후에만 가능하다.

2026-12-13 현재 외부 계정·도메인·유료 계약·카드 등록·광고 집행·실제 발송·PG 왕복은 모두 보류했다. **모든 공급자의 외부 시험과 운영 검증은 NOT RUN**이다. 여기 적은 경로와 인증은 현 코드 기준이다. 공급자 포털의 최신 메뉴, 요금, 할당량, 약관과 심사 요건은 계약 직전에 다시 확인한다. 등록 순서는 [운영 절차](LAUNCH_RUNBOOK.md), 변수 형식과 미설정 동작은 [통합 등록표](ENVIRONMENT_VARIABLES.md)에 있다.

## 공통 준비

- 회사 소유 계정으로 등록하고 담당자별 최소 권한, MFA와 복구 담당자를 지정한다. 약관과 예산을 승인하기 전에는 유료 플랜이나 사용량 과금을 켜지 않는다. 무료 구간도 초과 비용과 저장·전송·보존 비용을 확인한다.
- 개발·시험·staging·운영의 프로젝트, DB, 버킷, OAuth 앱, 발신 도메인과 키를 분리한다. 호스트 비밀 저장소에 등록한다. 설정 표의 `O`는 승인된 HTTPS origin이다. 로컬 시험은 http://127.0.0.1:3400 에서만 진행한다.
- `npm run diagnose`는 주입된 설정의 누락, 로컬 DB 접속과 최근 워커 상태를 진단한다. 인증 실습에서는 `node --env-file=.stampy-local/auth.env scripts/diagnose.mjs`를 사용한다. 공급자 계약 성공을 증명하지 않는다. 비밀은 CI 로그, 브라우저, Git, 고객지원 첨부에 넣지 않는다.
- 승인 후 준비된 staging에서만 `curl -fsS "$APP_BASE_URL/api/v1/health"`와 `curl -fsS "$APP_BASE_URL/robots.txt"`를 확인한다. 정상은 status ok와 색인 차단이다. HTTP 401/403은 키 범위·프로젝트·최근 MFA, 429는 제한, 5xx·시간 초과는 공급자 상태와 요청 UUID를 확인한다. 외부 변경 요청은 처리 여부를 조회한 뒤 재시도한다.

## 도메인과 호스팅 선택

| 선택지 | 필요한 계정·비용 시점 | 기술 조건과 결정 |
|---|---|---|
| [도메인 등록 예시](https://www.gabia.com/) | 필수, 회사 소유자. 등록·갱신 시 비용 | 후보 호스트가 지정한 A/AAAA 또는 CNAME, www 대표 주소, 소유권 TXT와 TLS 자동 갱신 확인. DNS 충돌 시 이전 값과 TTL 복구 |
| [Render](https://render.com/) | 웹과 워커 후보. 인스턴스 가동·저장·전송부터 조건 확인 | 상시 Node 24 웹과 별도 Background Worker, Dockerfile web/worker 타깃, 같은 지역의 DB. 비특권 Chromium namespace와 재시작·디스크 제한을 실증해야 채택 |
| [전용 VM 예시](https://aws.amazon.com/ec2/) | 대안. 인스턴스·디스크·백업·전송 및 운용 인력 | 격리 지원 커널과 전용 작업자 선택 가능. TLS, OS 패치, 인바운드 통제, 재시작과 로그 보관을 직접 운영 |
| [Vercel](https://vercel.com/) | 선택. 플랜 및 실행량 과금 조건 확인 | 정적 프런트 분리 시에만 검토. 현재 단일 origin, 장기 실행 worker와 Chromium에 별도 실행 환경이 필요해 단독 채택 보류 |

호스팅은 미확정이다. 하나의 웹 호스팅과 검증된 작업자 환경을 선택한다. 세 곳을 동시에 구매할 필요는 없다. 호스트의 서비스 설정에서 APP_ENV, APP_BASE_URL, PORT, DATABASE_URL, DATABASE_SSL_MODE, DATABASE_POOL_SIZE, BUILD_VERSION을 입력한다. HTTPS 공개 origin 하나와 API 접두사 /api/v1을 일치시킨다. 준비 명령은 `npm run build:production`, 웹은 `npm start`, 작업자는 `npm run worker`다. 1회 진단 `npm run worker -- --once`는 로컬 또는 승인된 시험 DB에서만 수행한다. [컨테이너 PDF 검사](PDF_WORKER_VALIDATION.md)가 실패하면 호스팅 채택을 중단한다.

## 데이터, 회원과 운영 도구

| 서비스 | 가입·비용·키 위치 | 코드와 검증 방법 | 활성화 전 확인 및 실패 대응 |
|---|---|---|---|
| [Supabase PostgreSQL](https://supabase.com/dashboard) | 필수 DB 후보. 조직 관리자, 프로젝트 생성 시 리전·컴퓨트·백업·연결 한도 확인. Connect에서 DATABASE_URL | pg LOCAL_VERIFIED. 운영 TLS verify-full과 전용 DB 사용자. 관리형 연결·CA·풀을 확인한 뒤 승인된 staging에서 `APPROVE_MIGRATION=staging npm run db:migrate`, `npm run diagnose` | 021까지 체크섬과 SELECT 1. 일반 브라우저 역할의 테이블 접근 금지. 실패하면 새 쓰기 중지, 원인 확인 및 검증한 복원본으로 전환 |
| [Supabase Auth](https://supabase.com/docs/guides/auth) | 회원 필수. 같은 프로젝트의 Auth 및 API Keys에서 URL, publishable과 서버 전용 secret. 월 사용자·발송량 조건 확인 | GoTrue LOCAL_VERIFIED. SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVER_SECRET_KEY, AUTH_PROVIDER, 별도 SESSION_SECRET·ENCRYPTION_KEY. /auth/v1 아래 관리·비밀번호·사용자 확인. `npm run test:auth` | Site URL과 허용 origin 최소화, JWT 발급자·대상 일치와 관리자 초대·MFA 확인. 자체 /confirm 흐름을 사용한다. staging은 Resend 준비 필요. 현재 hosted 공개 가입과 production 인증은 코드 차단. 승인 후 코드 변경과 계정 복원 리허설 필요 |
| [Supabase Storage](https://supabase.com/docs/guides/storage) | 증빙 전 필수. Storage 비공개 stampy-private 버킷. 용량·전송부터 비용 확인 | 로컬 파일 LOCAL_VERIFIED, staging 어댑터 IMPLEMENTED. STORAGE_PROVIDER, 같은 서버 키, EVIDENCE_STORAGE_APPROVED. /storage/v1/object/stampy-private/evidence/:id에 서버 apikey와 Bearer로 POST·GET·DELETE | 공개 URL과 익명 읽기 금지. 가상 이미지로 권한·재인증·접근 이력·백업·삭제 검증. 실패 시 신규 업로드 중지 및 고아 파일 대조 |
| [카카오 로그인](https://developers.kakao.com/) | 선택, 사업자 개발자 앱과 동의항목 심사. 앱 키와 보안에서 KAKAO_CLIENT_ID·KAKAO_CLIENT_SECRET, 공유용 KAKAO_JS_KEY 별도 | MOCK_VERIFIED. kauth.kakao.com/oauth/authorize, /oauth/token, kapi.kakao.com/v2/user/me. `O/api/v1/auth/callback/kakao`, state·S256 | 승인 후 로그인·취소·연결 해제·동일 계정 처리 확인. 오류 시 앱과 redirect URI 대조, 로그인 선택 해제. 메시지·유료 API는 별도 비용 확인 |
| [네이버 로그인](https://developers.naver.com/apps/) | 선택, 애플리케이션 관리자 Client ID·Secret, 검수 신청 전 사용 정보 확정 | MOCK_VERIFIED. NAVER_CLIENT_ID, NAVER_CLIENT_SECRET, NAVER_PKCE. nid.naver.com/oauth2.0/authorize, /oauth2.0/token, openapi.naver.com/v1/nid/me. `O/api/v1/auth/callback/naver` | state, 프로필 최소 범위, PKCE 지원 여부와 취소 확인. 실패 시 해당 제공자 중지. 이용·쿼터 조건 재확인 |
| [Resend](https://resend.com/) | 인증 메일 필수 후보. Domain 등록과 API Keys의 발송 전용 키. 발송량·플랜에 따른 비용 | 로컬 outbox LOCAL_VERIFIED, staging HTTP IMPLEMENTED. EMAIL_PROVIDER, RESEND_API_KEY, EMAIL_FROM, AUTH_SEND_ENABLED. Bearer POST api.resend.com/emails | 발신 도메인의 DKIM·SPF·DMARC 확인. 승인된 수신처에서 초대·재설정의 단회 사용 확인. 반송·자체 발송 이력 확인 전 재발송 금지. 수신 웹훅 미구현 |
| [NAVER Maps](https://www.ncloud.com/) | 선택. 콘솔 Maps 앱의 공개 Key ID. 결제수단 필요 여부와 호출별 과금 확인 | 실패·대체 목록 MOCK_VERIFIED. MAP_PROVIDER, NAVER_MAP_CLIENT_ID. Web 서비스 URL을 O로 한정. `npm run test:hosted` | 승인 후 등록 도메인에서 지도, 검증된 위치, 권한 거절과 한도 확인. 실패 시 키를 빼고 목록 유지 |
| [국세청 사업자 조회](https://www.data.go.kr/data/15081808/openapi.do) | 선택. 공공데이터포털 활용 신청·운영계정과 호출량 승인 확인 | MOCK_VERIFIED. BUSINESS_LOOKUP_PROVIDER, NTS_SERVICE_KEY, NTS_LOOKUP_ENABLED. api.odcloud.kr/api/nts-businessman/v1/status 또는 validate, POST와 serviceKey | staging만 허용. 키가 있는 URL을 로그에서 제거한다. 불명·시간 초과는 수동 검수로 보낸다. 자동 승인 금지 |
| [Sentry](https://sentry.io/) | 선택. 프로젝트 설정 Client Keys에서 DSN, 수집량·보존 비용 확인 | 로컬 오류 코드 LOCAL_VERIFIED. MONITORING_PROVIDER, SENTRY_DSN은 예약과 진단만 지원 | 실제 SDK 전송 미구현. 국외 처리·필드 제거·샘플링 검토 후 합성 오류 한 건으로 알림과 비밀 비노출 확인. 문제 시 로컬 로그 유지 |

OAuth는 두 앱 모두 서버가 code를 교환하고 Bearer로 프로필을 조회한다. 흐름 만료·취소 시 새로 시작한다. 실제 키를 쓰는 위 절차는 승인 후 진행한다. 지금은 외부 서비스 없이 `npm run test:auth`와 `npm run test:infra`로 로컬 공급자와 계약 대역만 확인한다.

## 결제와 정산

[토스페이먼츠](https://developers.tosspayments.com/)는 유료 모집 전 필요하다. 사업자 명의, 판매 페이지, 고객지원, 가격·환불 조항과 세금 증빙을 준비해 가맹 심사와 결제수단별 수수료·정산·보증 조건을 확인한다. 계약 또는 거래부터 비용이 발생할 수 있다. 개발자센터의 상점별 개별 연동 API 키에서 시험용 client와 secret을 분리 발급한다. PAYMENT_PROVIDER, PAYMENT_ENABLED, PAYMENT_MODE, PAYMENT_TEST_APPROVED, TOSS_CLIENT_KEY, TOSS_SECRET_KEY는 [결제 안내](TOSS_PAYMENTS_SETUP_GUIDE.md)를 따른다.

- [공식 샘플](https://github.com/tosspayments/tosspayments-sample/tree/d3011d48e736ec2be3d80f36dedbcc79a72c21b8/express-react) HEAD와 로컬 사본이 일치했다. v2 SDK 사용과 Basic 인증 POST /v1/payments/confirm의 orderId·amount·paymentKey를 대조했다. 현재 앱은 js.tosspayments.com/v2/standard를 사용한다.
- 현 코드의 조회는 GET /v1/payments/orders/{orderId}, 취소는 POST /v1/payments/{paymentKey}/cancel이다. 서버만 인증하며 변경 요청에는 기존 작업 UUID를 쓴다. 성공과 실패 복귀 경로는 `O/checkout/success`와 `O/checkout/fail`이다. `O/api/v1/payments/webhook`에서 PAYMENT_STATUS_CHANGED를 조회 계기로만 사용한다. 성공 화면이나 알림으로 단독 승인하지 않는다.
- [공식 API 문서](https://docs.tosspayments.com/reference)와 결제창 가이드는 두 차례 프록시 403이었다. 최신 고객 키·익명 처리, 승인 기한, 멱등 키 보관, 취소·영수증·웹훅 인증과 재전송, 오류 코드와 정산 API는 미확정이다. 11.5 합성 벡터의 서명 검증은 실제 제품과의 대조가 필요하다.
- `npm run test:infra`는 주입된 시험 전송 대역, `npm run test:auth`는 로컬 Mock 통합이다. 승인된 시험 상점에서 소액 **시험 모드** 승인·조회·부분/전액 취소, 순서 역전·중복·실패 응답, 명세서와 입금 대사를 별도 검증한다. 불확실하면 주문을 확인 중으로 유지하고 조회·복구한다. 운영은 설정만으로 열리지 않는다.

## 검색과 분석

| 서비스와 계정 | 값 위치·비용 시점 | 확인과 차단 해제 조건 |
|---|---|---|
| [Google Search Console](https://search.google.com/search-console/) 회사 Google 계정 | 도메인 속성 DNS TXT 또는 URL 속성 공개 코드 GOOGLE_SITE_VERIFICATION. 광고 계약과 별개 | 소유권 확인, 승인 뒤 XML 제출, URL 검사. 잘못된 canonical이면 공개 중지 후 수정 |
| [네이버 서치어드바이저](https://searchadvisor.naver.com/) 회사 네이버 계정 | 웹마스터 도구 사이트 등록과 공개 확인 문자열 NAVER_SITE_VERIFICATION | 허용된 HTML 확인 방법을 실제 적용해야 한다. 사이트 소유·수집·대표 경로 검증 후 제출 |
| [GA4](https://analytics.google.com/) 속성 편집자 | 웹 스트림 GA4_MEASUREMENT_ID, GA4_DEBUG. 유료 제품 전환·내보내기 비용 확인 | LOCAL_VERIFIED 미리보기. 별도 시험 속성에서 동의 전 무전송, 화면 이동 한 건, 철회 확인 |
| [GTM](https://tagmanager.google.com/) 컨테이너 게시 책임자 | GTM_CONTAINER_ID. 유료 등급 및 서버 태깅 인프라 비용 별도 | LOCAL_VERIFIED 미리보기. 태그별 권한·승인자와 버전 복구 확인. GA4 직접 전송 중복 금지 |
| [Meta Pixel](https://business.facebook.com/events_manager/) 비즈니스 관리자 | 데이터 소스의 META_PIXEL_ID. 광고 집행 시 예산 승인 필수 | 로컬 payload만 검증. 도메인 및 동의 검토 후 테스트 이벤트에서 브라우저 ID 확인 |
| [Meta CAPI](https://developers.facebook.com/docs/marketing-api/conversions-api/) 서버 담당자 | 이벤트 관리자 설정의 META_CAPI_ACCESS_TOKEN. 서버·전송 비용 확인 | 로컬 모의 재시도. 승인된 데이터 필드·API 버전 확정, 동일 ID 중복 제거 및 철회 처리 검증 |

`npm run test:seo`와 `npm run test:marketing`으로 외부 요청 없이 검증한다. 검색 소유권 문자열은 현재 등록 여부만 진단한다. 태그·광고·서버 전송 활성화 코드는 별도 승인 작업이다. 공식 웹 문서는 네트워크 제한을 받았다. 실제 신청 시 각 포털에서 최신 계약과 API 문서를 다시 대조하고 결과·일시·담당자를 [상태표](INTEGRATION_STATUS.md)에 기록한다.
