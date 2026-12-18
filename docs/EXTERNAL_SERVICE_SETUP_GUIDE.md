# STAMPY 외부 서비스 등록 안내서

## Phase 11 등록 안내

[서비스별 가입·비용·키와 점검](FINAL_SERVICE_SETUP_GUIDE.md), [통합 환경 변수](ENVIRONMENT_VARIABLES.md), [등록 및 복구 순서](LAUNCH_RUNBOOK.md)를 먼저 확인한다. 아래는 이전 단계의 배경 자료다. 계약, 발송, 실거래, 운영 계정 연결과 광고 활성화는 미실행이다.

## Phase 10 인수인계

현재 외부 가입·PG 계약·운영 결제는 보류 중이다. [상점 등록 및 검증 가이드](TOSS_PAYMENTS_SETUP_GUIDE.md)와 [서비스별 승인 조건](PHASE_10_REPORT.md#h-외부-서비스-등록)을 따른다. 기존 공급자의 실제 인증·발송·증빙 저장 검증도 독립적으로 필요하다.

## 09-C 등록 전 확인

현재 추가 신청·결제는 필요하지 않다. 사업자 상태는 외부 조회 없이 시험용 수동 검수로 처리한다. [공급자 계약](BUSINESS_VERIFICATION_PROVIDER.md)과 [미확정 결정](COMPLIANCE_DECISION_REGISTER.md)을 먼저 확인한다.

- 국세청 조회는 [공공데이터포털](https://www.data.go.kr/data/15081808/openapi.do)의 최신 명세, 시험 데이터, 발급 조건·비용, 인증키 인코딩과 호출량을 확인한다. 추후 승인된 신청자가 발급받은 키는 staging 서버 비밀 저장소의 NTS_SERVICE_KEY에만 둔다. BUSINESS_LOOKUP_PROVIDER와 NTS_LOOKUP_ENABLED는 기본 비활성이다. 별도 콜백은 없다.
- 증빙은 전용 테스트 프로젝트의 비공개 stampy-private 버킷과 evidence 경로를 검토한다. 익명·사용자 직접 접근 차단, 서버 키 분리, 업로드·조회·삭제·백업 및 수탁자 계약을 확인한다. EVIDENCE_STORAGE_APPROVED는 기본 false이며 [증빙 지침](PRIVATE_STORAGE_POLICY.md) 검토 전에는 유지한다.
- 설정 검토만으로 실조회, 외부 발송, 정식 공개 또는 실자료 사용을 승인하지 않는다. 실제 연동 검증과 비용·법률 승인은 각각 기록한다.

**지금 가입하거나 결제할 서비스는 없다.** 09-A는 검증된 로컬 기반과 비활성 연결 계약을 제공한다. 키 입력만으로 로그인·실제 결제·전송이 시작되지 않는다. 등록 전 담당자와 예산, 데이터 보관 국가, 심사 및 자동 결제 조건을 확인한다. 사용자 정보나 비밀값을 채팅·저장소·스크린샷에 붙이지 않는다.

## 내부 검증 이후 등록 순서

외부 계정 없이 [격리 검수](PHASE_08_5_REPORT.md)를 실행할 수 있다. 이번 검증에서는 실제 사업자 정보와 외부 결제 키를 사용하지 않았다.

1. 운영 주체와 비용 승인을 확인한 뒤 별도 staging의 호스팅·도메인·TLS, PostgreSQL, Auth, 비공개 저장소와 메일 발송 도메인을 준비한다. PDF를 제공할 환경에서 일반 사용자 권한과 격리를 유지한 채 Chromium 렌더링을 먼저 확인한다.
2. 개인정보 접근과 보존, 약관·사업자 고지, 판매 범위·단가·세금·취소·미달 기준을 승인한다. 선택한 경우에만 국세청 조회, 소셜 앱, 지도, 외부 모니터링을 각각 연결한다.
3. 토스 상점의 신청·심사 요건과 최신 명세를 다시 대조한다. 허가된 테스트 상점에서 승인·부분 및 전액 취소·웹훅·영수증과 실제 정산 자료의 필드를 검증한다. [시험 JSON](PAYMENT_RECONCILIATION.md)은 내부 누계 형식이다.
4. [환경 변수표](ENVIRONMENT_VARIABLES.md)에 따라 웹·워커의 비밀 설정을 분리한다. `npm run diagnose`의 CONFIGURED는 설정 유무만 설명한다. 실제 연결 시험의 시각과 결과를 따로 기록한다.
5. 운영 프로젝트와 키는 별도로 분리한다. [상용 전환 승인](COMMERCIAL_ACTIVATION_CHECKLIST.md)과 별도 변경 검토 전에는 운영 결제 경로를 열지 않는다.

아래 SITE는 승인된 HTTPS 사이트 주소다. 회원 인증과 시험 결제 경로는 구현했고 외부 운영 연결은 비활성 상태다. 공급자 콘솔에 등록하기 전 실제 구현 경로를 다시 확인한다.

## PostgreSQL, 인증과 파일 저장소

[Supabase](https://supabase.com/)에서 조직과 프로젝트를 만들 때 환경을 이름에 넣는다. 한국 사용자와 API 서버의 지연 시간, 개인정보 국외 이전 조건, 재해 복구 리전을 비교한다. 무료 테스트는 합성 데이터로만 진행하고 운영 전 중지 정책, 동시 연결, 저장·전송량, 백업 보존과 복구 지원을 확인한다. 요구량이나 서비스 수준이 무료 범위를 넘을 때만 유료 승인을 요청한다.

- 프로젝트 연결 정보에서 PostgreSQL URI를 찾는다. 상주 서버는 직접 연결을 우선하고 IPv4 전용 환경에서는 세션 풀러를 검토한다. 이관과 pg_dump는 직접 연결이 우선이다. 비밀번호를 URI 인코딩하고 쿼리 옵션은 별도 DATABASE_SSL_MODE=verify-full로 분리한다. 연결 수는 [DB 안내](POSTGRESQL_MIGRATION_GUIDE.md)를 따른다.
- 전용 DB에서 Data API 공개 범위와 public 스키마 권한을 먼저 제한한다. staging 승인 시에만 단발성 작업으로 `APPROVE_MIGRATION=staging npm run db:migrate`를 수행한다. 12개 이력과 체크섬, 계정 0건, 상태 API를 검증한다. 프로젝트 내 기존 테이블·확장과의 충돌은 관리형 환경에서 아직 확인하지 않았다.
- 프로젝트 API 설정에서 프로젝트 URL, publishable 키와 서버 비밀키를 구분한다. SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY와 SUPABASE_SERVER_SECRET_KEY에 매핑한다. DB 비밀번호와 서버 비밀키는 서로 다른 용도다. Auth 제공자 설정과 허용 리디렉션에 테스트 사이트만 추가하고 가입·인증·탈퇴를 관리형 프로젝트에서도 재검증한다.
- Storage에서 캠페인·브랜드·매장·리워드용 공개 버킷과 증빙·문의·보고서용 비공개 버킷을 분리한다. 사용자·조직 단위 정책으로 읽기와 쓰기를 나누고 익명·다른 조직 접근 거절, 제한 시간 서명 URL과 삭제를 확인한다. 현재 PDF 보관 위치는 PostgreSQL이다.

## 호스팅, 도메인과 HTTPS

[Render](https://render.com/)는 Docker 지원 호스트 후보이며 같은 기능의 자체 인프라도 가능하다. Vercel을 추가로 계약할 필요는 없다. 승인 후 GitHub에서 대상 저장소만 읽도록 연결한다. 검토된 커밋으로 자동 배포를 끈 웹 서비스를 준비하고 루트 Dockerfile 기본 web 단계와 [빌드·실행 안내](DEPLOYMENT_GUIDE.md)를 사용한다. 별도 작업자는 worker 타깃 빌드가 가능한 호스트 또는 사전 빌드 이미지를 사용한다. 샌드박스와 한글 PDF 시험이 실패하면 호스트 선정을 보류한다.

호스트에서 지정한 DNS 대상에만 도메인을 연결한다. 소유 확인, 인증서 발급·갱신, HTTPS 리다이렉트, Host 전달, /api/v1/health와 SPA 새로고침을 확인한다. APP_BASE_URL과 PUBLIC_SITE_URL은 같은 origin, API_BASE_URL은 SITE/api/v1이다. 쿠키는 향후 호스트에만 한정한다. 상시 작업자·메모리·대역폭·도메인 비용은 서비스 시작 전에 견적 승인한다.

## 토스페이먼츠

[개발자센터](https://developers.tosspayments.com/)와 [가맹점 안내](https://www.tosspayments.com/)에서 개발 계정과 실제 계약 절차를 구분한다. 승인 후 테스트 상점에서 **개별 API** 연동용 클라이언트 키와 시크릿 키 한 쌍을 확인한다. 위젯 키와 섞지 않는다. PAYMENT_PROVIDER=toss, TOSS_CLIENT_KEY, TOSS_SECRET_KEY를 테스트 환경에 등록한다. 서버에서만 비밀키를 읽는다.

- 성공·실패 이동은 SITE/checkout/success, SITE/checkout/fail, 웹훅은 SITE/api/v1/payments/webhook으로 구현했다. 실제 연결 전 이벤트별 공식 검증 또는 PG 재조회 방법을 확인한다.
- 테스트 주문은 조직·상품 버전·캠페인·주문번호·금액을 서버에서 고정한다. 브라우저 성공 화면만으로 권리를 지급하지 않는다. 재조회 결과와 중복·지연·취소·부분 환불·대사를 검증한다.
- 실활성 전 판매자 정보, 이용 조건, 환불 규정, 심사 서류, 가맹 계약, 수수료와 정산 조건을 공식 안내 및 계약서에서 확인한다. 금액과 심사 조건은 미확정이다.

## 09-B 인증 등록 순서

이 절차는 향후 승인된 환경에서 사용하는 안내다. 이번 실습에서는 외부 가입·앱 생성·메일 발송을 하지 않았다. SITE는 경로와 끝 슬래시가 없는 APP_BASE_URL이며 테스트와 운영은 프로젝트·앱·키·도메인을 각각 분리한다. 예시 도메인은 등록할 주소가 아니다.

### Supabase Auth

1. Supabase에서 승인된 조직과 전용 프로젝트를 선택한다. 새 프로젝트가 필요하면 데이터 위치, 예산과 사용량 제한부터 확인한다. Connect와 API Keys에서 프로젝트 URL, publishable 키, 서버 전용 secret 키를 확인한다. SUPABASE_URL에는 https://프로젝트참조.supabase.co 형식의 origin만 입력한다. 서버가 /auth/v1을 더한다. 키는 위 등록표대로 서버에만 둔다.
2. 이메일 인증 방식을 켜고 자동 확인과 외부 직접 가입을 끈다. 미확인 사용자는 관리자 API로만 만든다. 이메일 확인은 활성화한 채 유지한다. 서버가 확인·재설정 링크를 발급하고 GoTrue의 관리자 API로 반영한다. 관리형 버전에서 미확인 오류, password 정책, 토큰 issuer, 이메일 변경과 중복 알림 여부를 확인한다. 공급자의 자체 발송은 승인 전 테스트 수신함으로 격리한다.
3. URL Configuration에 Site URL을 SITE로 두고 필요한 정확한 Redirect URL만 허용한다. 이 구현의 메일은 자체 SITE/confirm으로 돌아온다. 와일드카드와 개발 주소를 호스팅 목록에 넣지 않는다. 카카오·NAVER 및 불필요한 소셜·익명 로그인은 끈다.
4. [세션](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/sessions.mdx)과 [MFA](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-mfa.mdx) 설정을 확인한다. 공급자 토큰 수명과 재사용 방지를 검토한다. 앱은 로그인 확인 직후 공급자 세션을 종료한다. 운영자는 STAMPY의 독립된 TOTP 검증을 통과해야 한다. 공급자 계정과 프로젝트 관리자도 별도 MFA를 적용한다.
5. AUTH_PROVIDER=supabase, 독립적인 SESSION_SECRET과 ENCRYPTION_KEY, PostgreSQL과 아래 메일 설정이 필요하다. [로컬 구성](AUTH_PROVIDER_GUIDE.md)은 Supabase 가입 없이 실행한다. 관리형 왕복·정책 검수·Data API 경계·비밀키 교체를 승인하기 전에는 production 활성화를 차단한다.

### 카카오 로그인

1. [카카오디벨로퍼스](https://developers.kakao.com/console/app)에 STAMPY 웹 서비스를 등록한다. 앱 대표 도메인은 해당 환경의 SITE다. [카카오 로그인 설정](https://developers.kakao.com/docs/ko/kakaologin/prerequisite)에서 사용 설정과 자동 연결을 켜고 OpenID Connect는 끈다. 이메일·프로필·전화번호 동의 항목은 사용하지 않는다.
2. [앱 → 플랫폼 키 → REST API 키](https://developers.kakao.com/docs/ko/app-setting/app)에서 카카오 로그인 리다이렉트 URI로 `SITE/api/v1/auth/callback/kakao`를 정확히 등록한다. 시험용 주소는 `node scripts/staging-check.mjs https://stampy-staging.onrender.com`으로 확인한다. 같은 REST API 키를 서버의 `KAKAO_CLIENT_ID`에, 해당 키의 활성화된 카카오 로그인 클라이언트 시크릿을 `KAKAO_CLIENT_SECRET`에 저장한다. 관리자 키나 JavaScript 키를 사용하지 않는다.
3. Supabase 기본 Kakao Provider도 검토했다. 중개 방식은 Supabase의 provider 설정에 REST API 키·secret과 대시보드가 제시하는 callback을 사용한다. 이번 방식은 [자동 계정 연결](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-identity-linking.mdx)을 피하기 위해 중개를 끄고 STAMPY 서버 한 곳에서만 키를 관리한다.
4. 키 저장만으로 로그인이나 가입이 열리지는 않는다. 시험 서버의 가입 정책, 카카오 앱과 콜백, 정보 수집 범위 검토 및 별도 시험 참여 코드가 필요하다. 승인된 설정에서만 일반 로그인과 가입 화면에 [카카오 공식 버튼](https://developers.kakao.com/tool/images/resource/preview/login-complete-ko.svg)을 표시한다. 관리자 로그인에는 표시하지 않는다.
5. [사용자 정보 조회](https://developers.kakao.com/docs/ko/kakaologin/rest-api) 시 `property_keys=["has_signed_up"]`으로 범위를 제한한다. 자동 연결이면 이 필드가 생략될 수 있다. 수동 연결 대기 상태는 거부하고 앱별 회원번호를 반올림 없이 저장한다. 로컬 모의 검증과 별도로 실제 시험 계정으로 인증 취소, S256 PKCE 코드 교환, 브랜드·체험단 선택, 약관 동의, 프로필 등록, 재로그인 및 재인증을 확인한다. 토큰, 회원번호, 참여 코드, 인가 코드가 붙은 URL을 기록하지 않는다.

### 네이버 로그인

1. [네이버 Developers](https://developers.naver.com/)에서 별도 애플리케이션을 등록한다. 네이버 로그인 사용 API와 PC·모바일 웹 서비스 환경을 지정한다. 서비스 URL에 SITE, Callback URL에 SITE/api/v1/auth/callback/naver를 입력한다. staging 예시는 https://staging.example.invalid/api/v1/auth/callback/naver 다. Client ID와 Client Secret을 각각 NAVER_CLIENT_ID와 NAVER_CLIENT_SECRET에 저장한다. 지도 키는 별개다.
2. 추가 프로필 항목은 최소화한다. 앱 단위 식별자만 사용하고 이메일은 STAMPY에서 별도 확인한다. 개발 상태의 멤버와 테스트 계정을 지정한다. Supabase 기본 공급자 이름을 임의로 입력하지 않는다. [Custom OAuth2 매핑 검토](ACCOUNT_LINKING_POLICY.md)에 따라 직접 어댑터를 사용한다.
3. 승인 코드와 state를 교환하고 Bearer 토큰으로 /v1/nid/me를 조회한다. 성공 코드 00과 response.id를 확인한다. 실제 앱의 PKCE 지원과 강제 여부를 확인한 뒤 NAVER_PKCE=true 적용을 평가한다. 거절, 만료, 동일 회원 재로그인, 권한 철회 후 동작도 확인한다.
4. 서비스 소개, 사용 목적, 로그인 화면·동의 항목 사용 증빙과 개인정보 처리방침 등 콘솔의 최신 검수 자료를 제출한다. 공식 버튼 규격을 확인하고 승인 및 운영 전환 후 허용 사용자 범위를 재검증한다.

### Resend 이메일

1. 승인된 [Resend](https://resend.com/) 계정에서 테스트 발송용 [도메인](https://resend.com/domains)을 추가한다. DNS 관리 화면에 콘솔이 제시한 레코드를 입력한다. 발송 하위 도메인을 분리하고 SPF·DKIM과 요구되는 MX, DMARC 정책 및 중복 레코드를 확인한다. 인증 완료 후 진행한다.
2. [API Keys](https://resend.com/api-keys)에서 대상 도메인 발송 전용 키를 발급한다. STAMPY 서버에 RESEND_API_KEY와 인증 도메인의 EMAIL_FROM을 저장한다. 클릭 추적·링크 재작성은 비활성화한다. API 키를 Supabase에 중복 저장하지 않는다.
3. 승인된 staging에서만 EMAIL_PROVIDER=resend와 AUTH_SEND_ENABLED=true를 함께 사용한다. 코드가 POST /emails로 검증·재설정·주소 변경·조직 및 관리자 초대 메일을 발송한다. 공급자 승인 테스트 주소와 예산 상한을 확인한 뒤 도달, 링크의 fragment 보존, 만료, 중복, 반송과 재시도를 검증한다. 로컬은 EMAIL_PROVIDER=outbox로 실제 외부 발송이 없다.

### 확인 근거와 한계

2026-12-13 기준 직접 문서 사이트는 연결 정책상 403을 반환했다. 공식 저장소에서 위 Supabase 소스 외에 [Kakao SDK 인증 코드](https://github.com/kakao/kakao_flutter_sdk/blob/master/packages/kakao_flutter_sdk_auth/lib/src/auth_code_client.dart), [Kakao SDK 토큰 요청](https://github.com/kakao/kakao_flutter_sdk/blob/master/packages/kakao_flutter_sdk_auth/lib/src/auth_api.dart), [Supabase Kakao 구현](https://github.com/supabase/auth/blob/master/internal/api/provider/kakao.go), [NAVER 코드 교환](https://github.com/naver/naver-openapi-guide/blob/master/ko/login/api/api.md), [NAVER 프로필](https://github.com/naver/naver-openapi-guide/blob/master/ko/login/profile/profile.md), [Resend 공식 SDK](https://github.com/resend/resend-node)와 도메인 옵션을 확인했다. 각 저장소의 최신 소스와 로컬 이미지 버전은 다를 수 있다. [Kakao REST](https://developers.kakao.com/docs/latest/ko/kakaologin/rest-api), [NAVER 콘솔](https://developers.naver.com/), [Resend 발송 규격](https://resend.com/docs/api-reference/emails/send-email)의 최신 웹 세부 사항, 가격, 검수 기준은 실제 등록 시 재확인한다.

## 지도

[NAVER Cloud](https://www.ncloud.com/)에서 Maps 사용 조건과 호출 과금을 확인한다. 승인 후 별도 테스트 앱에 Web Dynamic Map을 설정하고 Web 서비스 URL에 실제 HTTPS origin을 등록한다. 운영 앱은 운영 도메인만 등록한다. 브라우저용 Key ID만 NAVER_MAP_CLIENT_ID에 넣고 MAP_PROVIDER=naver로 선택한다. 로그인용 ID나 서버 비밀키를 넣지 않는다. SDK의 ncpKeyId 로딩·인증·타일 CSP와 사용량을 확인한 뒤 승인 매장, 목록 선택, 위치 거부를 점검한다. 현재 검증은 무키 및 모의 실패뿐이다.

## 오류 관측

[Sentry](https://sentry.io/)에서 프론트엔드와 Node 프로젝트를 구분하고 각 프로젝트의 SDK 연결 설정에서 DSN을 확인한다. SENTRY_DSN은 현재 서버 예약값이다. SDK 도입 때 기본 개인정보 수집을 끄고 쿠키, Authorization, URL 쿼리, 본문, 주소와 사용자 ID를 전송 전 제거한다. 합성 오류 한 건으로 환경·빌드·요청 ID와 민감 정보 누락을 대조한다. 이벤트량, 데이터 리전, 보존 기간과 요금 한도 승인 후에만 활성화한다.

## 근거와 미확인 범위

2026-12-13 직접 문서 사이트는 네트워크 정책상 403이었다. 아래 공식 공개 저장소의 내용을 교차 확인했다. 콘솔 메뉴 명칭, 최신 요금·심사·약관, OAuth 지원 목록, 웹훅 인증 세부사항, 실제 DNS 값과 SDK 정책은 등록 시 공식 문서에서 재확인해야 한다.

- [Supabase PG 연결](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/database/connecting-to-postgres.mdx), [버킷 권한](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/storage/buckets/fundamentals.mdx)
- [토스 공식 샘플](https://github.com/tosspayments/tosspayments-sample/tree/main/express-react), [네이버 로그인](https://github.com/naver/naver-openapi-guide/blob/master/ko/login/api/api.md), [카카오 SDK 안내](https://github.com/kakao/kakao_flutter_sdk)에서 관련 문서 경로 확인
- [Resend Node](https://github.com/resend/resend-node), [Sentry Node](https://github.com/getsentry/sentry-javascript/tree/develop/packages/node), [Render 예제](https://github.com/render-examples/express-hello-world)
- 후속 확인 대상은 [Kakao REST](https://developers.kakao.com/docs/latest/ko/kakaologin/rest-api), [지도 SDK](https://navermaps.github.io/maps.js.ncp/docs/tutorial-2-Getting-Started.html), [Render Docker](https://render.com/docs/docker), [토스 API](https://docs.tosspayments.com/reference)다.
