# 독립 최종 QA · Phase 13

## Phase 13 독립 재검수 · 2026-12-14 KST

인수 기준의 tests/*.test.mjs 40개에서 46개로 늘었다. 최종 실행별 통과 제목을 비교했다. **기존 111개, 신규 15개, 고유 126개 통과**. 새 파일 6개의 14건과 atlas-browser에 추가한 로드 복구 1건이다. 기존 검증 안에 추가한 단언은 신규 시험으로 세지 않았다. 별도 실행 138건 중 12개는 phase07과 phase08의 PGlite·PostgreSQL 재실행이다. 11.5와 12의 보고 숫자를 합산하지 않았다.

|실제 실행 명령 또는 묶음|PASS|FAIL|
|---|---:|---:|
|기본 서버·인프라·카테고리 12개 파일|42|0|
|npm run test:pg|18|0|
|npm run test:auth|29|0|
|npm run test:release-readiness|13|0|
|npm run test:rc|14|0|
|npm run test:rc-pdf|2|0|
|npm run test:production-readiness|12|0|
|개발 서비스 브라우저 6개 파일|7|0|
|npm run test:hosted · 격리 DB 지정|1|0|
|합계|138|0|

등록된 자동 시험의 최종 BLOCKED 0, NOT RUN 0, skip·취소 0. 공식 문서와 실제 외부·기기 시험은 아래 별도 범위다. 수정 도중 실패한 실행과 동일한 세부 명령의 재실행을 통과 숫자에 더하지 않았다.

```bash
npm run typecheck
npm run build:production
npm run build:phase02
npm run build:app
npm run check:public
node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,infra,payment-gateway,phase12-5}.test.mjs
node --test --test-concurrency=1 tests/{atlas,admin,business,reviewer,analytics,phase08}-browser.test.mjs
npm run test:infra
npm run test:auth
npm run test:release-readiness
npm run test:rc
npm run test:rc-pdf
npm run test:production-readiness
npm run test:notification-worker
npm run test:activation-security
npm run test:payment-contract
# 아래는 별도 test DB 환경에서 실행
npm run db:migrate
npm run test:pg
npm run test:hosted
npm run backup:drill
npm run worker -- --once
npm run diagnose
```

세부 명령 infra 6, notification-worker 2, activation-security 8, payment-contract 7은 상위 묶음과 중복이다. `test:phase12-5`의 파일은 위 명령으로 실행했다. 실제 환경과 Docker 빌드 방법은 [후보 명세](RELEASE_CANDIDATE_MANIFEST.md)에 있다. CI의 유료 실행이나 공급자 연결은 호출하지 않았다.

### A–L 경로와 증거

|흐름|Chromium에서 확인|별도 서버·DB 시험|
|---|---|---|
|A 리뷰어|가입·인증·로그인·프로필, 지도·목록·신청|실제 로컬 GoTrue와 DB 세션|
|B 브랜드|온보딩, 증빙 업로드·관리자 열람·승인, 브랜드와 매장 화면|조직과 소유권, 수동 버전 검수, 형식·보존|
|C 모집 구매|상품·주문·결제·공개 UI 및 실제 신청|승인된 캠페인 준비, 금액·가격 스냅샷, 중복 승인·권리와 공개|
|D 체험|관리자·리뷰어 작업 화면, 승인 후 피드백|선정 후보→선정→방문→제출→보완→재제출→승인 연속 경로는 API|
|E 보상|스탬프·스티커, 리워드·쿠폰 지급·본인 열람·사용|경합, 수량 한도, 코드 중복과 암호화, 원장·재고 대조|
|F 보고서|통계·보고서 화면|종료와 승인 수, PDF·CSV 실제 다운로드·수치 대조. 후속 복제 전 과정을 동일 브라우저로 연결하지 않았다|
|G 환불|부분·전액·초과 거절·정산 화면과 MFA|별도 PG 연결 경쟁, 환불 예약과 응답 유실 후 조회, 입금 차이|
|H 알림|운영 상태와 알림 화면|실제 업무 47개 큐 항목, 기한 알림 중복 방지, 로컬 접수, 429·제한·미상·반송|
|I 복구|별도 복원본에서 재로그인과 교환 내역|서버 프로세스 종료, 작업자 종료, DB 연결 단절, 재조회는 각각 별도 결함 주입|
|J 개인정보|계정·복구, 동의 변경과 증빙 권한|탈퇴·세션 폐기·철회·암호화·교차 접근 거절|
|K 미설정|위치 거절, 로그인 및 관리자 준비 상태|승인 없는 연결과 잘못된 설정에서 차단. 공식 인증 없는 일부 경로는 서버 기동 거절|
|L 운영 차단|외부 요청 없는 초기 로드|production/staging 설정·가짜 키, 강제 MOCK, 임의 게이트웨이, 잘못된 상점·통화 차단|

한 브라우저의 단일 세션으로 A–L을 모두 실행한 것은 아니다. 계정 준비와 시간 이동에 직접 API 및 합성 자료를 사용했다. 권한 경계, 중복 처리, 오리진, 리디렉션, 파일 재인코딩, 외부 다운로드 제한, 특수문자 검색과 HTML 이스케이프를 검사했다. 독립 모의해킹이나 운영 보안 인증은 미실행이다.

### 실제 측정과 재실행

- Linux Chromium 156, Node 24.22.3, PostgreSQL 17, 로컬 루프백. 61개 경로 × 8폭에서 가로 넘침 0. 각 경로의 최종 소형 화면 표본에서 alt 누락·레이블 누락·검사 대상 소형 링크/버튼 0. Tab, Escape, 모달 포커스, 접근성 트리, 동작 감소와 지도 확대를 표본 확인했다.
- 390px 홈 LCP 596ms, CLS 0, longtask의 50ms 초과분 합 4ms, load 171ms, JS 422,006B, 폰트 411,124B, 해당 이미지 항목 0B, 외부 리소스 0. img 요청 합계와 별도로 서버 빌드의 WebP 305,820B, PNG 107,393B, 번들 글꼴 94,788B를 디스크에서 확인했다. CTA 대비 7.08대 1. 24프레임 최대 간격 17ms. 지도 419ms, 관리자 538ms. TBT는 브라우저 관측 근삿값이다.
- 루프백 동시 50 요청 P95 홈 34ms, 목록 16ms, 상세 17ms, 관리자 184ms. 각 실패 0. 웹 주 JS 255KiB, 로컬 222KiB, Pages 221KiB. 운영 SLO·장기 부하·모바일 무선망은 미검증이다.
- 검수 중 422, 작은 조작부, 신규 탭 초기 요청 취소와 429는 [12.5 보고서](PHASE_12_5_REPORT.md)에 기록했다. test:hosted에 DB가 지정되지 않은 실행은 즉시 실패했다. 55432 격리 DB를 명시한 최종 실행이 통과했다. 환불 경합 DB 도우미의 게이트웨이 누락과 복구 컨테이너 이름도 수정했다.
- 별도 BLOCKED 범위는 최신 토스·소셜·Resend 공식 문서 원문 접근과 Firefox·WebKit 실행 환경이다. NOT RUN은 실제 PG TEST·운영 거래, 계약 정산, 관리형 Auth·Storage·복구, DNS·메일 실수신, 실제 단말과 전체 스크린리더 검증, 광고·실제 색인, 클라우드 실행·배포다.

### 11.5 독립 검수 기록

2026-12-14 KST. 이전 보고서의 106건을 다시 실행했다. 격리된 PostgreSQL·GoTrue·Mock PG와 Chromium을 사용했다. 수치 합계는 같은 명령 재시도·하위 명령을 더하지 않는다. 실제 PG, 외부 서비스, 운영 개인정보와 실제 휴대폰은 사용하지 않았다.

## 실행 결과

|실행 명령|검증 대상|종결 결과|
|---|---|---|
|npm run test:infra|공급자와 통신·스토리지·보안|6/6|
|npm run test:auth|GoTrue·가입·MFA·조직·검수·주문·환불|첫 실행 28/29. 모바일 1건 수정 후 단독 통과|
|npm run test:pg|일반 PG 마이그레이션·복원·경쟁·권한·집계·PDF|환경 재시작 후 전체 재실행 18/18|
|npm run test:hosted|운영형 셸과 지도·목록|1/1|
|[Phase 02~08 전체 Node 명령](RELEASE_CANDIDATE_MANIFEST.md)|데모, API, Chromium, 분석, 파일 DB 이관|첫 실행 38/39. 기존 일반 상품 응답 회귀 1건 수정 후 단독 통과|
|npm run test:release-readiness|SEO·마케팅·진단·복구·성능·보안·브라우저|첫 실행 12/13, 중단 회차 제외. 수정 후 전체 13/13|
|npm run test:seo, npm run test:marketing, npm run test:release-pdf|별도 교차검증|2/2, 동의 시계 수정 후 2/2, 1/1. 위 종합 검사에 포함|
|npm run test:rc|승인 차단 4, 결함·장애 3, 운영 2, 웹훅 3, 공개 경합 1, Chromium 1|최초 13/14, 페이지 준비 대기 보완 후 전체 14/14|
|npm run test:rc-pdf|독립 Docker 장문·동시 및 종료·재시작·파일 제공|신규 2/2|

최종 명령 합산 122건 통과, 미해결 실패 0건, 제목 기준 110개다. 기존 명령 기준 106건, 제목 중복 제외 94개다. 신규 16건은 위 기존 검사와 중복되지 않는다. 최초 실패와 재현 회차는 진단 이력에만 포함한다. `npm run typecheck`, `npm run build:production`, `npm run build:phase02`, `npm run check:public`, `npm run db:migrate`, `npm run worker -- --once`, `npm run diagnose`, `npm run backup:drill`, web·worker-paged 이미지 빌드가 성공했다. 진단의 워커 수신 시각은 1회 실행 후 LOCAL_VERIFIED로 확인했고 시간이 경과한 STALE도 관찰했다.

## 재현과 수정

- 모바일 인증 중 페이지 이동과 관찰이 겹쳐 CDP 컨텍스트가 사라졌다. 재로드 시 새 문서 시작 시각 확인과 읽기 전용 재관찰을 추가했다. 재시험 종료 시 DROP SCHEMA와 진행 중 요청이 40P01로 충돌해 HTTP → DB 풀 → 테스트 스키마 순으로 정리했다. `node --env-file=.stampy-local/auth.env --test tests/auth-browser.test.mjs` 통과. 신규 브라우저 실행에서도 초기 탭이 포트보다 늦게 생성되는 경우를 확인해 page target을 기다리게 했다.
- 일반 리워드 목록에 digital=false가 추가돼 기존 키 계약 검사에서 실패했다. 일반 상품의 기존 키를 유지하도록 고치고 `node --test --test-name-pattern='07-A reviewer' tests/phase07.test.mjs` 및 네이티브 PG 재검증을 통과했다. 기존 단언을 유지했다.
- 서버 모의 시계와 DB 시계 차이로 구매 집계가 누락됐다. 동의 직전 1초까지 허용되던 사례도 신규 시험에서 2건으로 재현했다. 수신 측 서버가 동의 시각을 기록하고 이전 거래를 제외하도록 수정해 유효한 1건만 남겼다.
- 동시 목록 50건 중 16건에서 HTTP 500이 발생했다. 같은 공개 정보의 중복 쿼리를 줄였다. DB 타임아웃이 직접 원인인지는 확정하지 않았다. 서버 인스턴스별 진행 중 공개 조회만 공유하며 완료·오류 후 즉시 해제한다. `npm run test:release-load`와 전체 출시 검사를 재실행했다.
- [연결 단절·프로세스 종료·복원](FINAL_RECOVERY_DRILL.md), [PDF](PDF_WORKER_VALIDATION.md), [웹훅](TOSS_API_CONTRACT_REVIEW.md)의 재현 원인과 잔여 검증은 각 기록에 있다. 시간·한도·권한 단언을 삭제하거나 실제 PG로 대체하지 않았다.

## 브라우저와 API의 경계

Chromium에서 공개 13, 리뷰어 5, 사업자 4, 관리자 5개 경로를 320·390·430·768·1024·1440·1920px로 순회했다. 가로 넘침, 검사한 이미지 대체 텍스트·폼 라벨 누락 및 검사 대상 소형 컨트롤 위반은 0이었다. 키보드 포커스, 모션 감소, 홈 CTA 대비 약 5.70, 동의 전 홈 제3자 리소스 요청 0건을 확인했다. 저장소의 기존 캐릭터·지도·스티커북·SVG 디자인을 유지했다. 전체 WCAG 감사나 실단말 인증은 아니다.

|사용자 시나리오|실제 Chromium 화면|서버/API 또는 별도 실험|
|---|---|---|
|1 리뷰어|가입·메일 확인 화면·프로필·로그인·복구·탐색|링크는 로컬 수신함에서 획득. 신청·권한·중복은 HTTP 연계|
|2 브랜드|가입·인증 증빙·관리자 승인, 상품 선택·견적·주문·Mock·공개 요청|조직·캠페인 준비와 동시 승인 등은 API 포함|
|3 캠페인|발견·상세·리뷰어 활동·스티커 화면|선정 후보 → 확정 → 체험 → 제출·보완·재제출·승인 및 원장 검증은 API 중심|
|4 보상|상품 생성, 재고, 교환, 취소, 쿠폰 지급·열람·사용 등록|사전 계정과 잔액은 API. 재고·이중 처리·권한은 DB 대조|
|5 성과|사업자 분석·보고서와 목록|파일 API 실제 PDF·CSV, 스냅샷·지표·조직 권한과 복제 감사. 복제에서 신규 견적까지 연속 클릭은 미실행|
|6 환불|모의 결제와 주문·재무 화면|부분·추가·전액·초과·동시 요청과 정산은 페이지 내 요청 및 서버 시험 포함|
|7 관리자|MFA, 증빙 검수, 설정·정책 기록·리워드·연동·콘텐츠·마케팅 화면|가격·문의·CMS·감사 기록은 서버 시험과 역할별 화면 검증을 결합|
|8 장애|진단과 주문 확인 화면|프로세스 종료·DB 복구·PG 결과 유실은 별도 로컬 프로세스와 DB에서 수행|
|9 개인정보|계정, 분석 선택·철회, 로그아웃|열람 요청·동의 이력·탈퇴 제한 및 세션 폐기는 API와 DB 검증|

Firefox·WebKit과 실제 휴대폰, 외부 인증 앱·메일 수신, 실제 지도, PG와 광고 네트워크는 미검증이다. [대표자 화면](OWNER_INITIAL_SETUP_GUIDE.md)은 합성 데이터를 사용한 실제 캡처다.

## 보안과 운영 부하

- auth, auth-compliance, release-security, phase06/07 시험에서 세션 수명, MFA 재사용·권한 회수, 조직·리뷰어·주문·파일·보고서의 타인 접근, 위험한 업로드, 티켓 재사용, CSRF·origin·감사 처리를 검사했다.
- SQL 바인딩 코드를 검토하고 실제 PG에서 따옴표와 구두점이 있는 검색의 범위와 정상 검색을 대조했다. CMS 스크립트·잘못된 링크 거부와 HTML 이스케이프, 고정 Storage origin·경로 거부, 리디렉션 제한, 오프라인 렌더러를 확인했다. SQL 삽입·XSS·SSRF의 전면 침투 시험은 수행하지 않았다.
- 서명·재전송·금액 변조·결제와 환불 중복, 원장 음수 제약·잠금, 스탬프 차감·재고 복원과 쿠폰 코드 보호를 확인했다. 금전 관련 합성 결과는 운영 결제 증거로 사용할 수 없다.
- 1·5·10·25·50 동시 요청, 기존 주문·교환·환불 반복과 관리자 경합을 로컬로 재검증했다. 최종 종합 검사에서 50 동시 요청의 p95는 홈 177ms, 목록 85ms, 상세 98ms, 관리자 1,800ms였다. 각 50건의 실패는 0건이다. 다른 동시 작업이 있어 전후 속도를 직접 비교하지 않는다.
- 같은 회차의 에뮬레이션 홈 관측 LCP 5,668ms, CLS 0, 차단 시간 합산 2,299ms였다. 화면 이동과 접근성 단언은 통과했으나 홈 초기 처리와 관리자 지연은 실제 단말·호스트에서 재프로파일링할 성능 과제다. 수집 지표를 현장 SLA로 사용하지 않는다.

## 성공 기록 대조표

실행 로그의 통과 제목만 추렸다. 같은 제목의 두 환경 검증은 한 행에 함께 표시한다. 오류 원문, 링크와 인증 정보는 포함하지 않는다.

<details>
<summary>110개 제목과 실행 묶음</summary>

|번호|실행 묶음|검사 이름|
|---:|---|---|
|1|infra|runtime isolation, missing settings and provider contracts|
|2|infra|public image and private report ACL, expiry, MIME, path and deletion|
|3|infra|rate limit and secure headers|
|4|infra|map loader fails safely for no key, network failure and auth rejection without network|
|5|infra|Production rejects Mock and exposes no payment methods even with all flags set|
|6|infra|Toss TEST transport shape, redirect safety, status and environment isolation without network|
|7|auth|Chromium A–J • real identity, order UI, concurrent requests, cancellation and settlement|
|8|auth|No automatic sale seeds, append-only offers and stale editor protection|
|9|auth|KRW fractions, tax modes, option units, exact coupon, stale or duplicate selections|
|10|auth|Immutable order quote, organization boundaries, idempotency, cancel and expiry|
|11|auth|Confirmation race, early, duplicate, forged and reversed status hints, server proof only|
|12|auth|Post-approval database failure, network loss, campaign change and recovery without charging twice|
|13|auth|One assigned purchase, separate reservation, automatic single consumption and capacity guard|
|14|auth|Distinct refund requests on separate PostgreSQL connections reserve the same balance only once|
|15|auth|Concurrent partial refund reservation, replay, stale approval, remaining total, tax request and reversal|
|16|auth|After PG refund, rollback internal writes and recover by worker lookup, never cancel again|
|17|auth|Reconcile settlement snapshots, duplicate import, permission, outbox, statement variance, KST metrics|
|18|auth|Independent PostgreSQL transactions compete for final brand coupon, release, reprice and deny IDOR|
|19|auth|Expiry race skips inflight approval, confirmed failure frees order, MFA and CSRF boundaries|
|20|auth|Explicit retry checks unchanged balance and reuses original operation after loss before PG commit|
|21|auth|Organization owner, secure raster, versioned manual decisions, inbox, protection and claims|
|22|auth|Synthetic provider contract, timeout, closed, mismatch and mock isolation|
|23|auth|Personal scope, encrypted requests, response history, publish and repeat consent|
|24|auth|Retention preview for nine categories, hold, dry run drift, approval and duplicate execution|
|25|auth|Verified organization still needs approval and channel checks, limited applicant fields and delivery scope|
|26|auth|kakao mock OAuth code flow, explicit linking and replay rejection|
|27|auth|naver mock OAuth code flow, explicit linking and replay rejection|
|28|auth|Mobile owner submits evidence and administrator manually approves the downloaded certificate in Chromium|
|29|auth|GoTrue signup, verification, origin, limits and session lifetimes|
|30|auth|Password reset, account changes, marketing and withdrawal|
|31|auth|MFA bootstrap and role revocation, step-up, suspension and expiry|
|32|auth|Pending organization drafts, isolation, invite redemption and withdrawal review|
|33|auth|Verified test fixture → campaign → review and rewards, admin and business reports|
|34|auth|Insecure hosted configuration rejected and __Host cookie attributes enforced|
|35|auth 단독 재검사|Mobile Chromium verifies reviewer recovery, brand onboarding and administrator MFA|
|36|02~08|admin console sections render for each role on desktop and mobile in Chromium|
|37|02~08|analytics, reports and the local reward shop render from server data on desktop and mobile|
|38|02~08|desktop and mobile business portal in Chromium|
|39|02~08|full flow: apply → select → review → approve grants stamps and sticker exactly once|
|40|02~08|changes requested lets the member resubmit; rejection does not|
|41|02~08|redemption: balance, idempotency, stock, per-user limit, refund|
|42|02~08|quota and role checks on selection|
|43|02~08|closed and upcoming campaigns refuse applications|
|44|02~08|only verified and approved venues reach the public map; demo venues stay in demo preview|
|45|02~08|map filters: region from data, venue type, search, area bounds and distance|
|46|02~08|partner inquiry: validation, idempotent retry and duplicate guard|
|47|02~08|older saved demo data is migrated without losing anything|
|48|02~08|Phase 02 HTTP + persistent PostgreSQL lifecycle, isolation and business rules|
|49|02~08|Phase 03 business lifecycle, pricing, reports and tenant boundaries|
|50|02~08|Phase 04 recommendation, reviewer lifecycle, growth, support and privacy|
|51|02~08|06-A roles, server-side permission guard and dashboard|
|52|02~08|06-B work inbox derives items from records, filters by permission and stores triage safely|
|53|02~08|06-B campaign and review decisions from the inbox reuse the existing award path once|
|54|02~08|06-C stamp ledger, reward inventory and redemption, support notes and disputes|
|55|02~08|06-D CMS publishes plain-text snapshots and settings are whitelisted and versioned|
|56|02~08|06-E role management blocks self-elevation and last SUPER_ADMIN removal; audit log is filterable and exports safely|
|57|02~08|06-F automation only flags work and sends one reminder; it never decides or changes records|
|58|02~08|06 integration: every console route is denied without its permission and allowed with it|
|59|02~08|07-G analytics stay responsive on a larger data set|
|60|02~08, pg|07-A integrity checks find real inconsistencies without changing them|
|61|02~08, pg|07-B periods are KST, half-open, Monday weeks, with flagged partial periods|
|62|02~08, pg|07-B KPI formulas: hand-computed counts, null for empty denominators, no double counting|
|63|02~08, pg|07-B engine over real API records matches the hand-computed scenario|
|64|02~08, pg|07-C business analytics: org-scoped dashboard, detail, comparison, costs and CSV export|
|65|02~08, pg|07-D reviewer analytics: own records only, stamp sources, monthly report and CSV|
|66|02~08, pg|07-E admin analytics center: sections, cost permissions, budgets and quality|
|67|02~08, pg|07-E data quality findings appear in the work inbox without being repaired|
|68|02~08, pg|07-F reports: snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit|
|69|02~08, pg|07-G access sweep: every analytics and report route by role and organization|
|70|02~08|home, discovery, detail and stamp feedback use server data|
|71|02~08, pg|public campaign list filters by one category or a comma list|
|72|02~08|reviewer workspace and discovery on desktop and mobile Chromium|
|73|02~08|Phase 03 file database upgrades in place and preserves existing stamp balances|
|74|07 단독 재검사, pg|07-A reviewer reward shop runs on the server ledger; unit cost is internal and snapshotted|
|75|pg|upgrade preserves records, FK and PK checks, rollback and checksum|
|76|pg|native concurrent applications, selection, review, redemption and refund|
|77|pg|PGlite to PostgreSQL with dry run, duplicate rejection and API equivalence|
|78|pg|independent consumers, transactional retry, failed jobs and recovery|
|79|pg|production route boundary ignores even valid development cookies|
|80|pg|hosted binding excludes seeds, inactive draft products and environment reuse|
|81|hosted|root SPA renders server records, filters venues and handles denied geolocation|
|82|release-readiness|optional local measurement, allowlisted first/last source, account binding, revocation and isolation|
|83|release-readiness|Mock payment retry, partial refunds and analytics stay transactionally deduplicated and internal|
|84|release-readiness|Chromium: discovery, first page view, keyboard, route changes, consent and role pages at seven widths|
|85|release-readiness|A–H: opt-in → verified organization, selection, rewards, reports, partial reversal, settlement, independent PostgreSQL restore|
|86|release-readiness|bounded loopback load and transactional replay on native PostgreSQL|
|87|release-readiness|parallel sandboxed Chromium renders multi-page Korean tables, bars and wrapped URLs|
|88|release-readiness|018 upgrade preserves records and PostgreSQL rejects a negative closing ledger balance|
|89|release-readiness|consent choices, public health, restricted diagnostics, origin and rollback-safe audit|
|90|release-readiness|new business pauses preserve order recovery, history and refunds|
|91|release-readiness|worker rollback after write, release on restart, duplicate enqueue, retry and dead letter|
|92|release-readiness|dashboard reads may overlap while manager suspension and logout stay fenced|
|93|release-readiness|anonymous HTML, canonical inventory and conditional structured data follow actual publication|
|94|release-readiness|CMS publish permission, safe SEO snapshots, scheduling and expiry|
|95|rc|release capabilities cannot be activated through flags, synthetic secrets or production mocks|
|96|rc|static hosted preflight skips all connections and redacts invalid input|
|97|rc|injected identity outage and private storage put/get/delete, failure, redirect and path restrictions|
|98|rc|delivery claim is single-use, accepted is distinct from failure and indeterminate response, no mail in audit|
|99|rc|Chromium: record decision, register and restock a coupon, redeem, cancel, issue, reveal and register use|
|100|rc|server consent clock excludes a delayed pre-consent conversion even one second earlier|
|101|rc|terminated PostgreSQL test connection rolls back its uncommitted change and pool recovers|
|102|rc|isolated HTTP process exits after mock capture, restart reconciles once without repeating capture|
|103|rc|50 concurrent public reads share only the current lookup, release on failure and never reuse a completed result|
|104|rc|decisions require recent operator MFA, consecutive versions, approved transitions and do not change prices|
|105|rc|digital reward: reserved stock, private grant, competing issue/use, code reuse, cancellation and ledger|
|106|rc|Toss local HMAC fixture rejects unsigned parsed objects and stale, modified, ambiguous or unbound bytes|
|107|rc|HTTP webhook verifies raw bytes before storage, acknowledges before lookup and deduplicates retries|
|108|rc|Toss test transport enforces store, amount, transaction, idempotency and timeout without a network|
|109|rc-pdf|non-root offline container produces concurrent Korean pages, footer and inline graphics, then drains children|
|110|rc-pdf|worker exit, failed retry and restart use the stored snapshot and one authorized PDF|

</details>
