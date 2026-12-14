# 외부 서비스 등록 관리표 · 2026-12-14

## Phase 13 차이와 견적 기준

현재 지출과 외부 프로젝트 신규 생성은 0건이다. 아래 공급자별 등록 링크·키 위치·과금 시점은 준비용이다. 현행 요금과 무료 상업 이용 범위는 계약 전 확인해야 한다. Render 웹과 작업자 또는 동등한 단일 호스트 구성을 비교한다. 웹·별도 VM·Vercel을 중복 구매하지 않는다.

- 4–7단계에서 개발 DB와 관리형 프로젝트를 분리하고, worker-paged 120초 실행 제한과 150초 예약 회수, 동시 연결 한도, 객체 복원과 데이터 위치를 확인한다.
- 9단계에서 RESEND_API_KEY는 서버 Secret에만 둔다. 인증 발송과 신규 거래 발송을 따로 승인한다. 반송 수신 서명과 이력 조회가 남아 있다.
- 11–12단계에서 [공식 샘플 검토 범위](TOSS_API_CONTRACT_REVIEW.md)를 PG 담당자와 대조한다. 결제창 카드 상품, 부분 취소, 실제 정산 파일과 재전송 계약을 확인한다.
- 14–15단계에서 검색 도메인 승인, 광고 동의와 위탁 정책·전송 필드를 검토한다. 선택 기능을 도입하지 않아도 내부 검수가 가능하다.

대표와 운영 담당자가 실제 계약을 준비할 때 사용할 목록이다. 이번 점검에서 새 계정·결제수단·도메인·유료 자원은 만들지 않았다. 모든 서비스의 실제 외부 시험은 미실행이다. **최소 구성**은 도메인 한 개, 웹과 워커 한 조합, PostgreSQL·Auth·비공개 Storage 한 프로젝트 조합, 인증 메일 한 곳, 유료 판매 시 PG 한 곳이다. 모니터링은 필수 운영 업무이며 특정 유료 도구는 선택이다.

## 비용·계정·입력 원칙

- 아래 **각 행의 초기비와 월 예상액은 모두 계약 확인 필요**다. 2026-12-14 현행 단가·무료 한도·상업 이용 허용 여부를 확정하지 않았다. 무료 표시만으로 상업 이용을 결정하지 않는다. 계약서·공식 요금표에서 부가세, 약정·해지·갱신, 한도, 사용량 초과 중지, 국외 이전·처리 지역, 백업 보관, 환율, 상한 알림을 기록한다.
- 초기 견적은 도메인·PG 가입 심사·설치 비용과 최초 충전액을 합산한다. 월 견적은 웹·워커·DB·저장·전송·인증·메일·감시의 고정료와 초과분, 거래액별 PG 비용, 실제 사용한 선택 서비스 비용을 분리한다. 리워드 매입 예산과 광고비는 별도로 승인한다.
- 아래 순번은 마지막 절의 등록 단계와 같다. 사업자 필수는 국내 유료 출시의 준비 기준이다. 다른 행의 사업자 증빙은 공급자 가입·비즈니스 전환·결제수단 요구를 계약 직전 확인한다. 회사 소유 계정과 MFA·복구 담당자가 공통으로 필요하다.
- 키는 선택한 호스팅의 서비스별 Environment/Secrets에 추가한다. staging과 production은 계정·키·DB·도메인을 분리한다. OAuth와 PG의 경로는 해당 환경의 `APP_BASE_URL` 뒤에 붙인다. 표에 없는 DNS·callback·webhook은 이 버전에서 사용하지 않는다. 클라이언트 공개 식별자 외에는 번들·문서·스크린샷·브라우저에 복사하지 않는다.
- [세부 등록 경로](FINAL_SERVICE_SETUP_GUIDE.md), [설정 검사](ENVIRONMENT_VARIABLES.md), [전환 작업](PRODUCTION_ACTIVATION_GAPS.md)도 함께 본다. 구성 완료 후에도 기능별 사용자 승인과 외부 시험 전까지 공개하지 않는다.

## 가입 대상과 검증 기준

|단계·서비스|필요도·계정과 비용 발생 시점|관리 위치·변수·주소|현재 근거 → 활성화 조건과 실패 대응|
|---|---|---|---|
|3 [공식 도메인](https://www.gabia.com/)|필수, 대표 또는 법인 명의. 등록·갱신|등록기관 DNS의 호스트 지정 A/AAAA/CNAME, www 대표 주소, 인증 TXT. APP_BASE_URL, PUBLIC_SITE_URL, API_BASE_URL|로컬 origin 검사 → TLS·리디렉션·갱신 시험. 오류 시 이전 레코드와 TTL 복원|
|4 [웹 호스팅 후보](https://render.com/)|필수 중 한 곳, 회사 팀 소유자. 인스턴스 시작·트래픽|Web Service의 web 이미지, Custom Domains, Health Check /api/v1/health, APP_ENV, PORT, BUILD_VERSION|로컬 빌드·HTTP → DB 준비와 비밀 주입 후 비공개 smoke. 실패 시 직전 이미지로 복구|
|4 [Background Worker](https://render.com/docs/background-workers) 또는 [VM](https://aws.amazon.com/ec2/)|실제 보고서 전 필수, 인프라 관리자. CPU·RAM·백업·전송|worker-paged, DB 설정, 이미지 내 STAMPY_PDF_ENGINE. 인바운드 공개 없음|Docker 로컬 → [호스트 격리·재시작 시험](PDF_WORKER_VALIDATION.md). 실패 시 신규 보고 중지·기존 PDF/CSV 보존|
|5 [Supabase PostgreSQL](https://supabase.com/dashboard)|필수 후보, 조직 소유자. 프로젝트·컴퓨트·백업|Connect에서 서버 접속 정보. DATABASE_URL, DATABASE_POOL_SIZE, DATABASE_SSL_MODE=verify-full. URL query 제외|PG17 복구 → 리전·TLS·연결 풀·격리·PITR 검증. 불일치 시 마이그레이션 중단|
|6 [Supabase Auth](https://supabase.com/docs/guides/auth)|필수 후보, Auth 관리자. 이용자·기능별 과금|프로젝트 API Keys의 SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVER_SECRET_KEY. AUTH_PROVIDER, 별도 생성 SESSION_SECRET·ENCRYPTION_KEY. Site URL과 /confirm|로컬 GoTrue → 직접 가입 우회 차단·검증 메일·세션·관리자 MFA 시험. 오류 시 공개 가입 중단|
|7 [Supabase Storage](https://supabase.com/docs/guides/storage)|인증 증빙 필수, Storage 관리자. 저장·전송|Storage에서 private stampy-private 버킷, evidence/ 접두사. STORAGE_PROVIDER, SUPABASE_URL, SUPABASE_SERVER_SECRET_KEY, EVIDENCE_STORAGE_APPROVED|로컬 암호화·주입 대역 → 공개 URL 거부·권한·삭제·복구 검증. 실패 시 업로드 중지|
|9 [Resend](https://resend.com/)|메일 필수 후보, 도메인 관리자. 플랜·발송량|Domains가 제공한 DKIM·SPF/MX 설정과 DMARC 검토, API Keys에서 발송 전용 RESEND_API_KEY. EMAIL_PROVIDER, EMAIL_FROM, AUTH_SEND_ENABLED|로컬 outbox·오류 대역 → 수신·반송·스팸·거래 알림 시험 및 전송 처리 승인. 불명은 재발송 전 조회|
|10 [카카오 로그인](https://developers.kakao.com/)|선택, 개발자 앱과 비즈니스 심사 확인. 사용량·부가 기능|내 애플리케이션의 REST API 키와 Client Secret, KAKAO_CLIENT_ID, KAKAO_CLIENT_SECRET. /api/v1/auth/callback/kakao|Mock → 동의항목·PKCE·계정 연결/해제. 실패 시 이메일 로그인 유지|
|10 [네이버 로그인](https://developers.naver.com/apps/)|선택, 회사 애플리케이션 관리자. 검수·이용 조건|내 애플리케이션의 NAVER_CLIENT_ID, NAVER_CLIENT_SECRET, NAVER_PKCE 지원 확인. /api/v1/auth/callback/naver|Mock → callback·state·계정 충돌 시험. 오류 시 비활성|
|10 [NAVER Maps](https://www.ncloud.com/)|선택, 클라우드 관리자. 결제수단·호출량|Console Maps 앱에서 Key ID와 웹 서비스 URL 등록. MAP_PROVIDER, NAVER_MAP_CLIENT_ID|로컬 지도 대체 화면 → 도메인·한도·실제 지도 확인. 오류 시 목록 제공|
|10 [국세청 사업자 조회](https://www.data.go.kr/data/15081808/openapi.do)|선택, 공공데이터포털 활용 신청자. 운영 전환·호출량 확인|활용 신청의 일반 인증키, BUSINESS_LOOKUP_PROVIDER, NTS_SERVICE_KEY, NTS_LOOKUP_ENABLED|모의·대역 → 최신 필드와 상태·진위 조회 승인 시험. 실패 시 담당자 수동 검수|
|11–12 [토스페이먼츠](https://www.tosspayments.com/)|유료 모집 필수, 사업자·PG 심사 필수. 가입·관리·거래·취소 수수료|[개발자센터](https://developers.tosspayments.com/) 상점 키와 MID. TOSS_CLIENT_KEY, TOSS_SECRET_KEY, TOSS_MID, TOSS_WEBHOOK_SECRET, 교체 시 TOSS_WEBHOOK_SECRET_PREVIOUS. 검증 키 위치는 상점 확인 필요. /checkout/success, /checkout/fail, POST /api/v1/payments/webhook|Mock·합성 서명 → [공식 대조](TOSS_API_CONTRACT_REVIEW.md)와 실제 시험 결제·취소·정산 이후 별도 코드 승인. 실패 시 신규 청구 정지·조회 대사|
|14 [Google Search Console](https://search.google.com/search-console/)|검색 시 조건부, 회사 Google 계정. 서비스·도구 이용 조건|도메인 속성 TXT 또는 URL 접두어 속성 HTML 태그 GOOGLE_SITE_VERIFICATION. /sitemap.xml|로컬 메타 → 소유권·canonical·색인 허가 확인. 오류 시 제출 중지|
|14 [네이버 서치어드바이저](https://searchadvisor.naver.com/)|국내 검색 시 조건부, 회사 네이버 계정. 이용 조건 확인|웹마스터 도구 사이트 등록의 HTML 태그 NAVER_SITE_VERIFICATION, /sitemap.xml|로컬 공개 페이지 → 도메인 확인·수집 시험. 오류 시 비공개 유지|
|15 [GA4](https://analytics.google.com/)|선택, 분석 관리자. 유료 등급·내보내기|관리 > 데이터 스트림의 GA4_MEASUREMENT_ID, 시험 GA4_DEBUG|미리보기 → 동의 뒤 DebugView·철회 및 비식별 확인. 오류 시 태그 중지|
|15 [GTM](https://tagmanager.google.com/)|선택, 컨테이너 관리자. 서버 호스팅 등 별도 비용|웹 컨테이너 ID GTM_CONTAINER_ID|dataLayer 대역 → 미리보기·버전 승인, GA 직접 설치와 중복 금지. 이전 버전 복구|
|15 [Meta Pixel](https://business.facebook.com/events_manager/)|선택, 비즈니스 관리자. 광고 집행·연계 도구 비용|이벤트 관리자 데이터 소스 META_PIXEL_ID|미리보기 → 광고 별도 동의·테스트 이벤트 확인. 실패 시 태그 제거|
|15 [Meta CAPI](https://developers.facebook.com/docs/marketing-api/conversions-api/)|선택, 데이터 소스 관리자. 게이트웨이·전송 비용|이벤트 관리자 전환 API의 서버 전용 META_CAPI_ACCESS_TOKEN과 META_PIXEL_ID|합성 전송 → 계약·개인정보 검토, Pixel과 event_id 중복 제거. 철회 시 대기열 폐기|
|4·13 [Sentry](https://sentry.io/) 또는 호스트 경보|오류 감시 필수, Sentry 선택. 이벤트·보관량|프로젝트 Client Keys의 SENTRY_DSN, MONITORING_PROVIDER. 대안은 호스트 로그·헬스·알림|DSN 예약만 존재. SDK 없음. 마스킹·수신자·시험 경보 확인 전에는 호스트 로그 유지|

## 대표의 등록 순서와 다음 단계 조건

|순번|필요한 결과와 확인|실패 시|
|---|---|---|
|1|사업자등록, 통신판매 등 적용 신고와 세무 책임 확인|전문가 확인 전 유료 계약 보류|
|2|가격·부가세·미달·환불·권리·개인정보·공급 정책 문서 승인|미결정을 기록하고 판매 금지|
|3|도메인 명의와 DNS 관리권 확인|구매·이전 보류|
|4|웹과 워커 한 조합의 지역·보안·복구·견적 승인|후보 재비교|
|5|빈 DB 환경 분리와 TLS, 백업·복원·마이그레이션 시험|복구본 검사 후 재시도|
|6|Auth 프로젝트 격리와 공개 직접 가입 차단 확인|접근 잠금 유지|
|7|비공개 버킷과 키 복구, 타 조직 접근 거부|자료 제출 정지|
|8|최초 관리자·인증 앱·비상 절차 준비. 실제 초대와 MFA 완료는 9 이후|공유 계정 금지, 초대 보류|
|9|메일 도메인 인증 후 허가된 시험 수신자·초대·MFA·재인증 검증|신규 가입 열지 않기|
|10|선택 도구의 심사·callback·대체 수단 시험|해당 도구 제외|
|11|사업자 서류, 모집 서비스 판매 경로, 정산계좌, 수수료 및 심사 완료|신규 청구 금지|
|12|시험 상점 키·서명 계약 확인, staging 전용 변경 승인|Mock만 유지|
|13|PG·Auth·파일·메일·PDF·모니터링·복구 증빙에 이상 없음|신규 기능 차단, 기존 건 대사|
|14|소유권 확인과 공개 승인된 페이지 목록 확정|비공개 베타는 noindex 유지|
|15|필요한 선택 도구만 동의·철회·위탁 검토 후 시험|분석·광고 OFF|
|16|별도 승인한 비공개 베타의 대상·종료 기준·지원 창구 확인|신규 초대 중지|
|17|별도 실제 결제 전환 승인과 제한적 운영 검증|신규 결제 중단 후 대사|
|18|미해결 P0/P1 해소, 운영자 서명과 복구 계획 확인 후 출시 승인|정식 공개 보류|

이번 단계에서는 어느 외부 등록 단계도 대신 실행하지 않았다.
