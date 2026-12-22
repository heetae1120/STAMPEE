# Phase 10 시험 결과

## 11.5 재검증

`tests/rc-webhook.test.mjs`의 합성 HMAC·HTTP 수신과 주입 전송 시험 3건, `tests/payment-gateway.test.mjs` 2건이 통과했다. 승인 응답 유실 직후 프로세스 종료와 재조회도 `tests/rc-faults.test.mjs`에서 확인했다. 전액·부분 취소와 대사는 로컬 Mock이다. 최신 공식 서명 호환과 PG 왕복은 미검증이다. [상세 대조표](TOSS_API_CONTRACT_REVIEW.md)와 [최종 QA](FINAL_INDEPENDENT_QA_REPORT.md)에 근거를 구분했다.

## Phase 10 당시 기록

2026-12-13에 Node 24.22.3, npm 11.19.1, Chromium 156.0.8078.79, PostgreSQL 17.12와 로컬 GoTrue v2.177.0으로 확인했다. 최종 집계는 91건 통과, 실패·취소·건너뜀 각 0건이다. 별도 환경에서 반복한 시나리오를 포함하며 재실행 횟수는 중복 합산하지 않았다.

| 실제 명령 | 통과 | 소요 시간 | 범위 |
| --- | ---: | ---: | --- |
| npm run test:infra | 5 | 0.26초 | 인프라, 비활성, Toss 시험 전송 대역 |
| npm run test:auth | 28 | 100.07초 | 네이티브 DB, 인증, 검수, 구매, 브라우저 |
| npm run test:pg | 18 | 27.55초 | 별도 PostgreSQL, 이관, 경쟁, PDF, CSV, 통계 |
| npm run test:hosted | 1 | 4.31초 | 운영형 셸과 개발 기능 차단 |
| 아래 Node 회귀 명령 | 39 | 113.81초 | 공개 데모, 캠페인·브랜드·리뷰어·보상·관리·CMS·보고서·성능·브라우저 |

```bash
export STAMPY_CHROME=/usr/bin/chromium
node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,admin-browser,business-browser,analytics-browser,reviewer-browser,phase08-browser}.test.mjs
```

빌드와 운영 절차도 확인했다. `npm run typecheck`, `npm run build:production`, `npm run build:phase02`, `npm run check:public`을 실행했다. 공개용 `npm run build`는 임시 복사본에서 47개 경로와 404 페이지 및 정적 리뷰 트리를 만들었다. 로컬 Docker web·worker 이미지를 빌드했다. 운영에 올리지 않았다.

두 격리 DB에서 `npm run db:migrate`와 `node --env-file=.stampy-local/auth.env scripts/migrate.mjs`로 018까지 확인했다. 일반 시험 DB에서 `npm run worker -- --once`, `npm run backup:drill`을 실행했다. 회원 환경의 `scripts/diagnose.mjs`에서 운영 미검증을 확인했다. 로컬 서버 health가 정상 응답했다.

## 실제 Chromium A~J

회원 인증 묶음의 [브라우저 시험](../tests/auth-commerce-browser.test.mjs) 한 건에서 아래 열 흐름을 실행했다. 실제 모바일 너비 화면 조작과 같은 출처의 browser fetch를 함께 썼다. 역할 전환에는 실제 시험 로그인으로 만든 세션을 사용했다. 이메일은 로컬 수신함에서 읽고 인증 증빙은 합성 이미지로 만들었다. 관리자 MFA와 증빙 업로드·점검은 기존 별도 브라우저 시험에서도 확인했다.

| 흐름 | 관찰 결과 |
| --- | --- |
| A | 가입·이메일·수동 검수, 상품 선택, 제출과 검토 승인, 견적·주문·모의 승인 버튼, 예약 시작, 실제 신청과 권리 사용 |
| B | 미검증 소유자 상품 조회 성공, 주문 403 |
| C | 금액 변경 422, 권리 미발급 |
| D | 승인 두 요청에 발급 이벤트 한 개 |
| E | 53,900원 전액 취소, 시작 전 권리 회수와 승인 캠페인 보존 |
| F | 1,000원과 2,000원 취소, 잔액 초과 거절 |
| G | PG 승인 응답 유실, 확인 중 화면에서 재조회로 복구 |
| H | 정원 2명에 신청 1명, 발표 전 추가 모집 후 신청 및 보상 약속 유지 |
| I | 첫 구매 100% 승인 쿠폰, 시험 PG 거래 0건, 유료 승인액 0원 |
| J | 53,900원 × 4 − 53,900원 − 3,000원 = 158,700원. 부분 환불 건 수수료 900원 차감 후 시험 확인액 50,000원과 일치 |

## 원자성과 보안

- [커머스 테스트](../tests/auth-commerce.test.mjs)에서 마지막 쿠폰에 독립 트랜잭션 두 건을 경합시켰다. 한 건만 성공했고 취소 후 재예약할 수 있었다. 중복 주문과 권리 중복 사용, 가격 변경 후 결제, 타 조직 접근을 거절했다.
- DB 트리거로 PG 승인 후 권리 저장 실패와 PG 취소 후 권리 회수 실패를 주입했다. 롤백 후 기존 거래를 조회하여 복구했다. 취소 요청 전송 실패 시 동일 작업 UUID 사용을 확인했다.
- 회원 행 FK 잠금 교착, 만료 작업 선행 시 일반 오류, 기존 모바일 인증 상태 안내 누락을 수정했다. 중간 실행의 실패를 수정하고 동일 검사 조건으로 다시 실행했다.
- [회원 회귀](../tests/auth.test.mjs)에서 사용 후 전액 취소 전후 원장, 스티커, 리뷰, 체험, 신청 테이블을 비교하고 기존 스탬프로 교환했다. ANALYST, 만료 MFA, 사업자 직접 승인과 CSRF 요청도 차단했다.
- [공급자 계약 시험](../tests/payment-gateway.test.mjs)은 네트워크 없이 요청 형식과 비활성 조건을 검사한다. 실제 PG가 수락했다는 증거는 없다.

## 검증하지 않은 범위

공식 개발 문서 HTTP 403, 시험 상점 키 및 승인 부재로 외부 결제창·승인·조회·취소·이벤트·영수증·정산을 검증하지 않았다. 실제 사업자 자료, 운영 DB, 외부 발송, 유료 서비스, 실결제, 실환불과 배포는 범위에서 제외했다.

## 최종 실행 기록

아래는 실행기 출력에서 성공한 시험명과 시간만 추린 기록이다. 비밀, 인증 세션 및 시험 DB 내용은 제외했다.

<details><summary>infra · 5 PASS</summary>

```text
✔ runtime isolation, missing settings and provider contracts (4.479687ms)
✔ public image and private report ACL, expiry, MIME, path and deletion (89.928022ms)
✔ rate limit and secure headers (4.233945ms)
✔ map loader fails safely for no key, network failure and auth rejection without network (24.267786ms)
✔ Toss TEST transport shape, redirect safety, status and environment isolation without network (98.373288ms)
```

</details>

<details><summary>auth · 28 PASS</summary>

```text
✔ Mobile Chromium verifies reviewer recovery, brand onboarding and administrator MFA (19203.813287ms)
✔ Chromium A–J • real identity, order UI, concurrent requests, cancellation and settlement (12118.360825ms)
✔ No automatic sale seeds, append-only offers and stale editor protection (1818.654736ms)
✔ KRW fractions, tax modes, option units, exact coupon, stale or duplicate selections (1615.03194ms)
✔ Immutable order quote, organization boundaries, idempotency, cancel and expiry (2010.65729ms)
✔ Confirmation race, early, duplicate, forged and reversed status hints, server proof only (2291.583982ms)
✔ Post-approval database failure, network loss, campaign change and recovery without charging twice (2419.01378ms)
✔ One assigned purchase, separate reservation, automatic single consumption and capacity guard (1889.75809ms)
✔ Concurrent partial refund reservation, replay, stale approval, remaining total, tax request and reversal (2037.290435ms)
✔ After PG refund, rollback internal writes and recover by worker lookup, never cancel again (1728.591094ms)
✔ Reconcile settlement snapshots, duplicate import, permission, outbox, statement variance, KST metrics (2133.211157ms)
✔ Independent PostgreSQL transactions compete for final brand coupon, release, reprice and deny IDOR (2168.965888ms)
✔ Expiry race skips inflight approval, confirmed failure frees order, MFA and CSRF boundaries (2133.869564ms)
✔ Explicit retry checks unchanged balance and reuses original operation after loss before PG commit (1653.448915ms)
✔ Organization owner, secure raster, versioned manual decisions, inbox, protection and claims (3654.308191ms)
✔ Synthetic provider contract, timeout, closed, mismatch and mock isolation (3.48787ms)
✔ Personal scope, encrypted requests, response history, publish and repeat consent (2705.389456ms)
✔ Retention preview for nine categories, hold, dry run drift, approval and duplicate execution (1583.921289ms)
✔ Verified organization still needs approval and channel checks, limited applicant fields and delivery scope (3140.721549ms)
✔ kakao mock OAuth code flow, explicit linking and replay rejection (2432.072359ms)
✔ naver mock OAuth code flow, explicit linking and replay rejection (2202.846709ms)
✔ Mobile owner submits evidence and administrator manually approves the downloaded certificate in Chromium (11556.735665ms)
✔ GoTrue signup, verification, origin, limits and session lifetimes (2457.042824ms)
✔ Password reset, account changes, marketing and withdrawal (3290.924638ms)
✔ MFA bootstrap and role revocation, step-up, suspension and expiry (2285.433343ms)
✔ Pending organization drafts, isolation, invite redemption and withdrawal review (1882.467252ms)
✔ Verified test fixture → campaign → review and rewards, admin and business reports (4140.532826ms)
✔ Insecure hosted configuration rejected and __Host cookie attributes enforced (1.232901ms)
```

</details>

<details><summary>pg · 18 PASS</summary>

```text
✔ 07-A reviewer reward shop runs on the server ledger; unit cost is internal and snapshotted (968.618436ms)
✔ 07-A integrity checks find real inconsistencies without changing them (476.637044ms)
✔ 07-B periods are KST, half-open, Monday weeks, with flagged partial periods (3.103497ms)
✔ 07-B KPI formulas: hand-computed counts, null for empty denominators, no double counting (2.164273ms)
✔ 07-B engine over real API records matches the hand-computed scenario (734.384073ms)
✔ 07-C business analytics: org-scoped dashboard, detail, comparison, costs and CSV export (1625.191889ms)
✔ 07-D reviewer analytics: own records only, stamp sources, monthly report and CSV (869.097764ms)
✔ 07-E admin analytics center: sections, cost permissions, budgets and quality (1291.995064ms)
✔ 07-E data quality findings appear in the work inbox without being repaired (533.332304ms)
✔ 07-F reports: snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit (7061.35942ms)
✔ 07-G access sweep: every analytics and report route by role and organization (1431.341722ms)
✔ public campaign list filters by one category or a comma list (967.274415ms)
✔ upgrade preserves records, FK and PK checks, rollback and checksum (475.382448ms)
✔ native concurrent applications, selection, review, redemption and refund (2967.758577ms)
✔ PGlite to PostgreSQL with dry run, duplicate rejection and API equivalence (5442.047672ms)
✔ independent consumers, transactional retry, failed jobs and recovery (477.128402ms)
✔ production route boundary ignores even valid development cookies (579.9963ms)
✔ hosted binding excludes seeds, inactive draft products and environment reuse (449.665476ms)
```

</details>

<details><summary>hosted · 1 PASS</summary>

```text
✔ root SPA renders server records, filters venues and handles denied geolocation (3965.161457ms)
```

</details>

<details><summary>regression · 39 PASS</summary>

```text
✔ admin console sections render for each role on desktop and mobile in Chromium (28858.390175ms)
✔ analytics, reports and the local reward shop render from server data on desktop and mobile (18780.9072ms)
✔ desktop and mobile business portal in Chromium (13889.698488ms)
✔ full flow: apply → select → review → approve grants stamps and sticker exactly once (4563.402156ms)
✔ changes requested lets the member resubmit; rejection does not (4766.65898ms)
✔ redemption: balance, idempotency, stock, per-user limit, refund (2446.223849ms)
✔ quota and role checks on selection (10727.846615ms)
✔ closed and upcoming campaigns refuse applications (1054.525659ms)
✔ only verified and approved venues reach the public map; demo venues stay in demo preview (3723.184596ms)
✔ map filters: region from data, venue type, search, area bounds and distance (284.16472ms)
✔ partner inquiry: validation, idempotent retry and duplicate guard (1670.331038ms)
✔ older saved demo data is migrated without losing anything (1100.867259ms)
✔ Phase 02 HTTP + persistent PostgreSQL lifecycle, isolation and business rules (7644.176938ms)
✔ Phase 03 business lifecycle, pricing, reports and tenant boundaries (4622.631319ms)
✔ Phase 04 recommendation, reviewer lifecycle, growth, support and privacy (6019.487049ms)
✔ 06-A roles, server-side permission guard and dashboard (4442.10036ms)
✔ 06-B work inbox derives items from records, filters by permission and stores triage safely (3265.203045ms)
✔ 06-B campaign and review decisions from the inbox reuse the existing award path once (4001.076914ms)
✔ 06-C stamp ledger, reward inventory and redemption, support notes and disputes (3899.324195ms)
✔ 06-D CMS publishes plain-text snapshots and settings are whitelisted and versioned (3198.019273ms)
✔ 06-E role management blocks self-elevation and last SUPER_ADMIN removal; audit log is filterable and exports safely (2616.156804ms)
✔ 06-F automation only flags work and sends one reminder; it never decides or changes records (3085.740883ms)
✔ 06 integration: every console route is denied without its permission and allowed with it (3394.439475ms)
✔ 07-G analytics stay responsive on a larger data set (13673.736432ms)
✔ 07-A reviewer reward shop runs on the server ledger; unit cost is internal and snapshotted (3575.093634ms)
✔ 07-A integrity checks find real inconsistencies without changing them (2582.35851ms)
✔ 07-B periods are KST, half-open, Monday weeks, with flagged partial periods (3.255626ms)
✔ 07-B KPI formulas: hand-computed counts, null for empty denominators, no double counting (1.462018ms)
✔ 07-B engine over real API records matches the hand-computed scenario (3001.026917ms)
✔ 07-C business analytics: org-scoped dashboard, detail, comparison, costs and CSV export (4606.267566ms)
✔ 07-D reviewer analytics: own records only, stamp sources, monthly report and CSV (2953.68494ms)
✔ 07-E admin analytics center: sections, cost permissions, budgets and quality (3010.561936ms)
✔ 07-E data quality findings appear in the work inbox without being repaired (2491.318285ms)
✔ 07-F reports: snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit (13915.741963ms)
✔ 07-G access sweep: every analytics and report route by role and organization (3368.389912ms)
✔ home, discovery, detail and stamp feedback use server data (7715.88774ms)
✔ public campaign list filters by one category or a comma list (4671.770868ms)
✔ reviewer workspace and discovery on desktop and mobile Chromium (13128.500315ms)
✔ Phase 03 file database upgrades in place and preserves existing stamp balances (4085.655426ms)
```

</details>
