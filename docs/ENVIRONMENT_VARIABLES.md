# 환경 변수와 등록 위치

## Phase 13 추가 설정과 차단 경계

|이름|위치와 의미|
|---|---|
|PUBLIC_SIGNUP_ENABLED, AUTH_SEND_ENABLED|서버. identity, email, signup 코드 승인 및 게시 약관을 추가 확인한다|
|TRANSACTION_SEND_ENABLED|메일 작업자. 기본 비활성. EMAIL_PROVIDER, EMAIL_FROM, RESEND_API_KEY와 email·transactions 승인이 모두 필요하다|
|EVIDENCE_STORAGE_APPROVED|증빙 전용. STAMPY 비공개 버킷·서버 Secret과 evidence 승인이 필요하다. 공개 이미지는 publicImages 별도 검토|
|PAYMENT_MODE, PAYMENT_ENABLED|기본 OFF. 실습 MOCK, 승인 전 staging TEST 전송 대역만 사용한다. TOSS_MID, 종류가 일치하는 키 쌍, 서버 SESSION_SECRET 및 릴리스 심사 조건을 검사한다|
|GOOGLE_SITE_VERIFICATION, NAVER_SITE_VERIFICATION|실제 인덱싱이 승인된 홈페이지에만 제한된 문자로 소유권 값을 넣는다. SEARCH_INDEXING 설정만으로 허용하지 않는다|
|MEASUREMENT_POLICY, META_GRAPH_VERSION|승인된 개인정보 동의 버전과 확인된 API 버전. 추적은 기본 OFF. CAPI 토큰은 서버 전용이다|
|STAMPY_LAB_CONTAINER, STAMPY_PAGED_IMAGE|격리 실습의 identity-db 컨테이너 및 빌드한 worker-paged 이미지 이름. 기본값은 이전 실습 이름이다|

활성화 여부는 server/activation.mjs에서 기능마다 제어한다. 진단은 형식과 누락 키 이름을 표시한다. 실제 키, DSN, 계정, 파일을 보고서에 첨부하지 않는다.

## 11.5 사전 검사

`.env.staging.example`과 `.env.production.example`에는 이름과 비활성 기본값만 둔다. 값은 웹 또는 필요한 워커의 비밀 설정에 주입한다. 아래 기준이 이전 단계의 설정 조건에 우선한다.

|변수|등록 위치와 제한|
|---|---|
|PUBLIC_SIGNUP_ENABLED|인증 서버, 기본 false. 가입 코드 검토와 정책 확정 전 비활성|
|TOSS_MID|서버와 PG 전용 작업자의 해당 상점 식별자. 합성 시험에서는 mId와 결합한다|
|TOSS_WEBHOOK_SECRET, TOSS_WEBHOOK_SECRET_PREVIOUS|같은 상점 웹훅 전용 키와 회전 중의 이전 키. API 키와 분리한다. 시험 파서는 16~512자, 서로 다른 값만 허용한다. 공식 인코딩과 발급 위치는 확인이 필요하다|
|STAMPY_PDF_ENGINE|worker-paged 안에서만 weasyprint. 나머지는 chromium 기본. 웹 이미지에 강제 설정하지 않는다|
|AUTH_SEND_ENABLED, EVIDENCE_STORAGE_APPROVED, NTS_LOOKUP_ENABLED, PAYMENT_ENABLED|각 기능 설정과 별도 승인 코드가 함께 필요하다. 운영 결제는 계속 OFF|

기본 `npm run diagnose`는 키 자체를 출력하지 않는다. HTTPS origin, 환경 혼용, 공급자, 서명, 분석 형식, 기능별 차단을 표시한다. 미설정 서비스는 NOT_CONFIGURED, 잘못된 형식·연결 실패는 종료 코드 1이다. 로컬 PostgreSQL URL이 들어 있으면 연결·마이그레이션 체크섬과 환경, 마지막 2분 내 worker_pulse, 정책 상태를 읽는다. `node --env-file=.stampy-local/auth.env scripts/diagnose.mjs`로 인증 실습 DB를 확인한다. STALE은 현재 워커 수신 확인 필요, BINARY_ONLY는 PDF 실행 파일 존재만 의미한다. PDF 실제 생성은 해당 이미지에서 `node scripts/pdf-check.mjs`로 확인한다. 승인 후 외부 DB·공급자 점검은 [운영 절차](LAUNCH_RUNBOOK.md)의 별도 작업이다.

## Phase 10 결제 설정

`PAYMENT_ENABLED=false`, `PAYMENT_MODE=OFF`, `PAYMENT_TEST_APPROVED=false`가 기본이다. `npm run auth:start`의 test 실습 전용 진입점만 별도 Mock 기본값을 사용한다. worker는 같은 시험 DB와 mock 선택값을 명시한다. [토스 설정표](TOSS_PAYMENTS_SETUP_GUIDE.md)의 조건에 더해 외부 TEST 전송을 허용하는 별도 코드 검토가 필요하다. 콜백과 웹훅은 APP_BASE_URL에서 유도한다. 운영 결제는 항상 차단된다.

## Phase 09-C 서버 설정

| 변수 | 기본값 및 사용 조건 |
|---|---|
| BUSINESS_LOOKUP_PROVIDER | disabled. mock은 로컬 test만, nts는 hosted staging 형식의 주입 시험 함수만 |
| NTS_LOOKUP_ENABLED | false. 명시적 true와 키가 함께 있어야 함 |
| NTS_SERVICE_KEY | 빈 값. 서버 전용 비밀이며 URL 로그와 오류 수집에서 제외 |
| EVIDENCE_STORAGE_APPROVED | false. staging에서만 별도 저장소·권한·개인정보 검토 후 사용 |

기존 SESSION_SECRET과 ENCRYPTION_KEY는 독립된 32바이트 난수다. 암호화 키 변경에는 기존 증빙과 본문의 복호화·재암호화 및 번호 HMAC 재색인이 필요하다. 파일의 변수 예시만으로 공급자 활성화를 승인하지 않는다.

개발에서는 .env.development.example을 참고해 로컬 .env에 필요한 값만 둔다. dev:phase02만 .env를 자동으로 읽는다. 다른 명령은 현재 프로세스의 환경을 읽는다. 예를 들어 로컬 전용 셸에서 검토한 파일에만 `set -a; source .env; set +a`를 사용한다. 서비스별 호스팅 환경 설정에 별도 등록하고 서버·작업자를 재시작한다. .example 파일에는 값이나 실제 URL을 채워서 커밋하지 않는다. DEMO는 서버 환경 변수를 사용하지 않는다.

| 변수 | 필수 조건과 형식 | 등록처 |
|---|---|---|
| APP_ENV, STAMPY_ENV | development 기본, test, staging, production. 후자는 기존 별칭이며 동시 지정 시 일치 | 서버·작업자·CLI |
| NODE_ENV | 컨테이너 production, 개발 서버에서 production 금지 | 서버 |
| PORT, BASE | 1~65535, 개발 기본 8080, 관리형 클라우드는 3000 권장. BASE는 데모·개발 빌드 및 serve 기본 /STAMPY/. 운영 빌드는 / 고정 | 서버, BASE만 빌드 |
| APP_BASE_URL | 호스팅 필수. 경로와 끝 슬래시 없는 HTTPS origin | 서버·작업자·마이그레이션 |
| PUBLIC_SITE_URL, API_BASE_URL | 선택. 각각 APP_BASE_URL과 그 뒤에 /api/v1을 붙인 주소만 허용 | 위와 동일 |
| DATABASE_URL | PG 필수. postgresql URI, 비밀번호 특수문자 인코딩. query·fragment 금지. 로컬은 loopback의 stampy_test 또는 stampy_development로 시작하는 DB | 서버 비밀 설정 및 CLI |
| DATABASE_SSL_MODE, DATABASE_POOL_SIZE | 로컬 기본 disable, 호스팅 verify-full 강제. 풀 1~50, 기본 5 | 각 PG 프로세스 |
| NODE_EXTRA_CA_CERTS | 필요 시 신뢰할 PG CA PEM 파일 경로. 검증 해제 금지 | 서버·작업자·CLI |
| STAMPY_DB_DIR | 로컬 개발 파일 DB 기본 .stampy-local/pgdata, test 기본 메모리 | 개발만 |
| LOCAL_PG_PASSWORD | 매 실습 세션 생성하는 Compose 임시 암호 | 로컬 셸만 |
| APPROVE_MIGRATION | 호스팅 수동 이관 시 해당 APP_ENV와 같은 문자열. 상시 등록 금지 | 단발성 CLI |
| SESSION_SECRET, ENCRYPTION_KEY | 각각 독립된 32바이트 난수의 64자리 hex. 세션 HMAC과 MFA·PKCE용 AES-GCM | 서버 비밀 저장소 |
| AUTH_PROVIDER, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY | supabase, 프로젝트 HTTPS URL과 공개 가능 키. SUPABASE_SERVER_SECRET_KEY도 필수다. mock은 로컬 예약값 | 서버, 공개 키도 현재 번들에 주입하지 않음 |
| KAKAO_CLIENT_ID, KAKAO_CLIENT_SECRET, NAVER_CLIENT_ID, NAVER_CLIENT_SECRET | 공급자별 OAuth 앱 ID·비밀값. 각각 쌍으로 설정 | STAMPY 인증 서버만 |
| STORAGE_PROVIDER, SUPABASE_SERVER_SECRET_KEY | local 또는 supabase 후보. 서버 비밀키는 공개 금지 | 서버 비밀 설정 |
| EMAIL_PROVIDER, RESEND_API_KEY, EMAIL_FROM | outbox 또는 resend 후보. API 키와 검증된 발신 주소 | 인증 서버 |
| AUTH_SEND_ENABLED | Resend 설정과 별도 코드 승인이 필요하다. 기본 false | 서버 |
| NAVER_PKCE | NAVER 웹 지원 확인 후 true. 카카오는 S256 고정 | 서버 |
| SUPABASE_AUTH_URL | 로컬 GoTrue의 http://127.0.0.1:59999 | 생성된 auth.env |
| LAB_PASSWORD, LAB_JWT_SECRET | 폐기 가능한 실습 PG와 로컬 JWT 서명 전용 | 생성된 compose.env |
| ADMIN_INVITE_EMAIL | 최초 초대 대상. 단발성 환경 변수로만 전달 | 보호된 CLI |
| PAYMENT_PROVIDER, TOSS_CLIENT_KEY, TOSS_SECRET_KEY | 로컬 mock 또는 staging toss. 개별 API 키 쌍의 test 또는 live와 ck 또는 sk 접두 구분. 위젯 키 미지원 | 서버 비밀 설정, 시험 client만 준비 응답에 공개 |
| MAP_PROVIDER, NAVER_MAP_CLIENT_ID | naver 선택 시 브라우저용 Key ID. 비어 있으면 대체 목록 | 서버가 /assets/map-config.js로 공개. GitHub Pages는 [Actions 저장소 변수와 게시 전 검사](NAVER_MAPS_SETUP.md)를 별도로 사용 |
| MONITORING_PROVIDER, SENTRY_DSN, BUILD_VERSION | local 또는 sentry 후보. DSN은 예약, 버전은 7~40자 소문자 hex | 서버·작업자 |
| STAMPY_CHROME | 실행 가능한 Chromium 절대 경로, PDF 서버는 공통 경로 자동 탐색, Linux 화면 테스트는 명시 | 작업자 및 테스트 |
| STAMPY_TEST_PG, STAMPY_PERF_CAMPAIGNS, STAMPY_PERF_REVIEWERS, STAMPY_PERF_LIMIT_MS | 테스트 도우미의 PG 선택 1, 성능 규모 150·20과 한도 5000 ms 기본 | 테스트만 |

모든 PROVIDER 기본값은 disabled다. 로컬 mock, local, outbox는 호스팅에서 거절한다. 선택된 공급자 값과 키 존재 여부는 진단용이다. Toss 키 접두 검사 외 타 공급자의 프로젝트·키 소속은 자동 판별할 수 없으므로 환경별 계정과 비밀 저장소를 물리적으로 분리한다. 키 등록만으로 외부 연동 검증을 인정하지 않는다. npm run auth:start와 auth:admin, test:auth는 .stampy-local/auth.env를 사용한다.

## Phase 11 등록표

기본은 서버 설정이다. 아래 식별자는 공개용으로 발급될 수 있어도 현재 브라우저에 전달하지 않는다. 실습과 staging은 운영 리소스와 분리한다. 적용 전에 해당 환경의 비밀 저장소에 등록하고 서버·워커를 재시작한다. 운영 비밀과 로컬 예시 파일을 섞지 않는다.

| 변수 | 필요 여부, 공개 범위와 형식 | 등록처와 미설정 결과 | 확인 |
|---|---|---|---|
| SEARCH_INDEXING | 선택, 서버 정책. 개발·시험 disabled. 운영 공개 승인 뒤에만 approved | 웹 서버. 미지정 시 전부 차단 | /robots.txt, /sitemap.xml, test:seo |
| GOOGLE_SITE_VERIFICATION, NAVER_SITE_VERIFICATION | 선택, 확인 문자열. 시험은 빈 값, 운영은 각 소유권 확인 화면의 공개 코드 | Search Console·서치어드바이저. 존재 진단만 지원. DNS 또는 HTML 확인 절차 별도 | /admin/operations, 공급자 소유권 확인 |
| KAKAO_JS_KEY | 선택 공개 앱 키. 시험·운영 앱별 값 | 카카오 앱 키. SDK 자동 로드 없음 | 도메인 등록과 승인된 공유 카드 확인 |
| GA4_MEASUREMENT_ID, GA4_DEBUG | 선택 공개 G-측정ID, true/false. 운영 false | GA4 웹 스트림. 없으면 직접 미리보기 없음 | test:marketing, 승인 후 DebugView |
| GTM_CONTAINER_ID | 선택 공개 GTM-컨테이너ID, 환경별 분리 | GTM 관리. 있으면 Google 직접 경로 대신 dataLayer 미리보기 | test:marketing, 승인 후 Tag Assistant |
| META_PIXEL_ID | 선택 공개 숫자 ID. 시험과 운영 데이터 소스 분리 | 이벤트 관리자. 없으면 Pixel 미리보기 없음 | test:marketing |
| META_CAPI_ACCESS_TOKEN | 선택 **서버 비밀**. 시험·운영에 각각 발급, 예시 비움 | 이벤트 관리자 서버 연결. 없으면 CAPI 미리보기 없음 | test:marketing, 승인 후 테스트 이벤트 중복 확인 |

공급자 환경 변수의 형식·계약·검증 경로는 [서비스별 등록표](FINAL_SERVICE_SETUP_GUIDE.md)와 함께 사용한다. 승인 전 검색 플래그를 바꾸지 않는다. GA4·GTM·Meta·Sentry 외부 전송 및 운영 결제는 값 등록만으로 실행되지 않는다. 진단은 키 원문을 출력하지 않는다.
