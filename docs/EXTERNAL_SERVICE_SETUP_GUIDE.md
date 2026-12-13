# STAMPY 외부 서비스 등록 안내서

**지금 가입하거나 결제할 서비스는 없다.** 09-A는 검증된 로컬 기반과 비활성 연결 계약을 제공한다. 키 입력만으로 로그인·실제 결제·전송이 시작되지 않는다. 등록 전 담당자와 예산, 데이터 보관 국가, 심사 및 자동 결제 조건을 확인한다. 사용자 정보나 비밀값을 채팅·저장소·스크린샷에 붙이지 않는다.

## 준비 순서

1. 09-B에 테스트 전용 DB, 인증 공급자와 격리된 테스트 호스트를 먼저 정한다. 시험용 도메인과 운영 도메인을 분리하고 실제 도메인 구매는 승인 후 진행한다.
2. 09-B~C에 필요한 소셜 로그인·메일·비공개 저장소만 추가한다. 지도와 오류 모니터링은 선택 기능이다.
3. 10-A에서 상품과 환불 조건이 승인된 뒤 10-B 테스트 키로 주문 검증을 진행한다. 실키와 가맹 계약은 11-C 출시 검토 후에만 준비한다.
4. 호스팅 설정에서 환경을 **staging**으로 먼저 선택한다. [변수표](ENVIRONMENT_VARIABLES.md)의 이름과 공급자가 발급한 값을 하나씩 등록하고 비밀값은 비밀 설정으로 표시한다. 웹과 작업자가 공유해야 하는 DB 설정은 양쪽에 넣는다. 새 프로세스에서 npm run diagnose를 확인한다. CONFIGURED는 등록 상태만 뜻한다.
5. 운영 환경은 별도 프로젝트·앱·키를 새로 등록한다. 테스트 값을 복사해 환경 이름만 바꾸지 않는다. 각 서비스의 연결 증빙과 승인 내역을 [체크리스트](INTEGRATION_STATUS.md)에 남긴다.

아래 SITE는 승인된 HTTPS 사이트 주소다. 예시 경로는 코드의 예약 계약이며 현재 로그인·결제 수신 라우트는 열리지 않는다. 공급자 콘솔에 등록하기 전 실제 구현 경로를 다시 확인한다.

## PostgreSQL, 인증과 파일 저장소

[Supabase](https://supabase.com/)에서 조직과 프로젝트를 만들 때 환경을 이름에 넣는다. 한국 사용자와 API 서버의 지연 시간, 개인정보 국외 이전 조건, 재해 복구 리전을 비교한다. 무료 테스트는 합성 데이터로만 진행하고 운영 전 중지 정책, 동시 연결, 저장·전송량, 백업 보존과 복구 지원을 확인한다. 요구량이나 서비스 수준이 무료 범위를 넘을 때만 유료 승인을 요청한다.

- 프로젝트 연결 정보에서 PostgreSQL URI를 찾는다. 상주 서버는 직접 연결을 우선하고 IPv4 전용 환경에서는 세션 풀러를 검토한다. 이관과 pg_dump는 직접 연결이 우선이다. 비밀번호를 URI 인코딩하고 쿼리 옵션은 별도 DATABASE_SSL_MODE=verify-full로 분리한다. 연결 수는 [DB 안내](POSTGRESQL_MIGRATION_GUIDE.md)를 따른다.
- 전용 DB에서 Data API 공개 범위와 public 스키마 권한을 먼저 제한한다. staging 승인 시에만 단발성 작업으로 `APPROVE_MIGRATION=staging npm run db:migrate`를 수행한다. 11개 이력과 체크섬, 계정 0건, 상태 API를 검증한다. 프로젝트 내 기존 테이블·확장과의 충돌은 관리형 환경에서 아직 확인하지 않았다.
- 프로젝트 API 설정에서 프로젝트 URL, publishable 키와 서버 비밀키를 구분한다. SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY와 SUPABASE_SERVER_SECRET_KEY에 매핑한다. DB 비밀번호와 서버 비밀키는 서로 다른 용도다. Auth 제공자 설정과 허용 리디렉션에 테스트 사이트만 추가하고 가입·인증·탈퇴는 09-B 구현 후 검증한다.
- Storage에서 캠페인·브랜드·매장·리워드용 공개 버킷과 증빙·문의·보고서용 비공개 버킷을 분리한다. 사용자·조직 단위 정책으로 읽기와 쓰기를 나누고 익명·다른 조직 접근 거절, 제한 시간 서명 URL과 삭제를 확인한다. 현재 PDF 보관 위치는 PostgreSQL이다.

## 호스팅, 도메인과 HTTPS

[Render](https://render.com/)는 Docker 지원 호스트 후보이며 같은 기능의 자체 인프라도 가능하다. Vercel을 추가로 계약할 필요는 없다. 승인 후 GitHub에서 대상 저장소만 읽도록 연결한다. 검토된 커밋으로 자동 배포를 끈 웹 서비스를 준비하고 루트 Dockerfile 기본 web 단계와 [빌드·실행 안내](DEPLOYMENT_GUIDE.md)를 사용한다. 별도 작업자는 worker 타깃 빌드가 가능한 호스트 또는 사전 빌드 이미지를 사용한다. 샌드박스와 한글 PDF 시험이 실패하면 호스트 선정을 보류한다.

호스트에서 지정한 DNS 대상에만 도메인을 연결한다. 소유 확인, 인증서 발급·갱신, HTTPS 리다이렉트, Host 전달, /api/v1/health와 SPA 새로고침을 확인한다. APP_BASE_URL과 PUBLIC_SITE_URL은 같은 origin, API_BASE_URL은 SITE/api/v1이다. 쿠키는 향후 호스트에만 한정한다. 상시 작업자·메모리·대역폭·도메인 비용은 서비스 시작 전에 견적 승인한다.

## 토스페이먼츠

[개발자센터](https://developers.tosspayments.com/)와 [가맹점 안내](https://www.tosspayments.com/)에서 개발 계정과 실제 계약 절차를 구분한다. 10-B에 테스트 상점에서 **개별 API** 연동용 클라이언트 키와 시크릿 키 한 쌍을 확인한다. 위젯 키와 섞지 않는다. PAYMENT_PROVIDER=toss, TOSS_CLIENT_KEY, TOSS_SECRET_KEY를 테스트 환경에 등록한다. 서버에서만 비밀키를 읽는다.

- 성공·실패 이동은 SITE/checkout/success, SITE/checkout/fail, 웹훅은 SITE/api/v1/payments/webhook으로 예약했다. 실제 연결 전 이벤트별 공식 검증 또는 PG 재조회 방법을 확인한다.
- 테스트 주문은 조직·상품 버전·캠페인·주문번호·금액을 서버에서 고정한다. 브라우저 성공 화면만으로 권리를 지급하지 않는다. 재조회 결과와 중복·지연·취소·부분 환불·대사를 검증한다.
- 실활성 전 판매자 정보, 이용 조건, 환불 규정, 심사 서류, 가맹 계약, 수수료와 정산 조건을 공식 안내 및 계약서에서 확인한다. 금액과 심사 조건은 미확정이다.

## 카카오와 네이버 로그인

[카카오 Developers](https://developers.kakao.com/)와 [네이버 Developers](https://developers.naver.com/)에서 개발자 등록 후 환경별 앱을 만든다. 서비스 이름·웹 origin을 입력하고 앱 인증 설정에서 클라이언트 식별자와 비밀값을 확인한다. 카카오 REST API 키 사용 방식과 비밀키 활성화 조건은 실제 연동 시 재확인한다. KAKAO_CLIENT_ID, KAKAO_CLIENT_SECRET 또는 NAVER_CLIENT_ID, NAVER_CLIENT_SECRET에 대응시킨다.

직접 OAuth를 구현할 때는 SITE/api/v1/auth/callback/kakao 또는 SITE/api/v1/auth/callback/naver를 정확히 일치시킨다. Supabase Auth가 중개할 경우 공급자 앱에는 Supabase가 제시하는 콜백을 등록하고 최종 SITE 복귀 경로는 Auth 쪽에서 제한한다. 두 공급자의 기본 지원을 가정하지 않는다. 이메일 등 필수 최소 동의 항목, 테스트 팀원, 동의 거부·재로그인·탈퇴를 확인한다. 공개 전 양사 최신 검수·동의 항목별 별도 승인 여부를 확인한다.

## 이메일

[Resend](https://resend.com/) 가입 후 [발송 도메인](https://resend.com/domains)을 추가한다. DNS 관리 화면에 공급자가 실제 제시한 레코드를 입력하고 인증 완료를 기다린다. SPF·DKIM 충돌과 DMARC 정책을 확인한다. [API 키](https://resend.com/api-keys)에서 범위가 제한된 키를 발급해 작업자의 RESEND_API_KEY에 저장한다. EMAIL_FROM에는 검증된 주소를 지정한다. 현재는 EMAIL_PROVIDER=outbox로 템플릿과 중복 키만 확인한다. 향후 테스트 발송은 공급자 테스트 주소·한도와 승인을 확인한 다음 진행한다. 실제 수신자 목록은 사용하지 않는다.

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
