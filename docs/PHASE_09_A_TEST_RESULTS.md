# Phase 09-A 검증 증빙

2026-12-13 · 로컬 Node 24, PostgreSQL 17.12 및 호스트 Chromium. 각 실행에서 테스트 이름과 집계·성능 줄을 발췌했다. 중복 재실행은 합산하지 않는다.

## 기존 회귀와 성능

```text
✔ admin console sections render for each role on desktop and mobile in Chromium (23451.057354ms)
✔ analytics, reports and the local reward shop render from server data on desktop and mobile (14965.568982ms)
✔ desktop and mobile business portal in Chromium (14127.675878ms)
✔ full flow: apply → select → review → approve grants stamps and sticker exactly once (4183.842315ms)
✔ changes requested lets the member resubmit; rejection does not (4939.153652ms)
✔ redemption: balance, idempotency, stock, per-user limit, refund (2808.030472ms)
✔ quota and role checks on selection (10649.986251ms)
✔ closed and upcoming campaigns refuse applications (1286.134356ms)
✔ only verified and approved venues reach the public map; demo venues stay in demo preview (3562.566014ms)
✔ map filters: region from data, venue type, search, area bounds and distance (294.953077ms)
✔ partner inquiry: validation, idempotent retry and duplicate guard (1536.730685ms)
✔ older saved demo data is migrated without losing anything (815.65557ms)
✔ Phase 02 HTTP + persistent PostgreSQL lifecycle, isolation and business rules (5493.092566ms)
✔ Phase 03 business lifecycle, pricing, reports and tenant boundaries (3703.209834ms)
✔ Phase 04 recommendation, reviewer lifecycle, growth, support and privacy (4883.317545ms)
✔ 06-A roles, server-side permission guard and dashboard (6135.506096ms)
✔ 06-B work inbox derives items from records, filters by permission and stores triage safely (4134.240829ms)
✔ 06-B campaign and review decisions from the inbox reuse the existing award path once (5446.099944ms)
✔ 06-C stamp ledger, reward inventory and redemption, support notes and disputes (4096.264973ms)
✔ 06-D CMS publishes plain-text snapshots and settings are whitelisted and versioned (2577.079294ms)
✔ 06-E role management blocks self-elevation and last SUPER_ADMIN removal; audit log is filterable and exports safely (2654.137599ms)
✔ 06-F automation only flags work and sends one reminder; it never decides or changes records (2542.402526ms)
✔ 06 integration: every console route is denied without its permission and allowed with it (3349.933724ms)
✔ 07-G analytics stay responsive on a larger data set (17348.935283ms)
ℹ data: 151 campaigns, 3003 applications (built in 9507 ms)
ℹ business dashboard (all): 322 ms
ℹ business dashboard (3m): 273 ms
ℹ business campaign detail: 31 ms
ℹ business compare (5): 29 ms
ℹ business CSV (campaigns): 235 ms
ℹ report generate (period all): 187 ms
ℹ reviewer analytics: 14 ms
ℹ admin growth: 100 ms
ℹ admin retention: 41 ms
ℹ admin business: 11 ms
ℹ admin segments: 166 ms
ℹ admin content: 37 ms
ℹ admin stamps: 11 ms
ℹ admin rewards: 8 ms
ℹ admin costs: 7 ms
ℹ admin operations: 46 ms
ℹ admin quality: 127 ms
✔ 07-A reviewer reward shop runs on the server ledger; unit cost is internal and snapshotted (3459.191618ms)
✔ 07-A integrity checks find real inconsistencies without changing them (2971.52423ms)
✔ 07-B periods are KST, half-open, Monday weeks, with flagged partial periods (3.935776ms)
✔ 07-B KPI formulas: hand-computed counts, null for empty denominators, no double counting (2.463743ms)
✔ 07-B engine over real API records matches the hand-computed scenario (3453.290887ms)
✔ 07-C business analytics: org-scoped dashboard, detail, comparison, costs and CSV export (3645.062565ms)
✔ 07-D reviewer analytics: own records only, stamp sources, monthly report and CSV (2932.656886ms)
✔ 07-E admin analytics center: sections, cost permissions, budgets and quality (3653.234879ms)
✔ 07-E data quality findings appear in the work inbox without being repaired (2869.715842ms)
✔ 07-F reports: snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit (11200.398688ms)
✔ 07-G access sweep: every analytics and report route by role and organization (2703.714102ms)
✔ home, discovery, detail and stamp feedback use server data (7725.347259ms)
✔ public campaign list filters by one category or a comma list (3224.107631ms)
✔ reviewer workspace and discovery on desktop and mobile Chromium (9806.002586ms)
✔ Phase 03 file database upgrades in place and preserves existing stamp balances (5472.996677ms)
ℹ tests 39
ℹ suites 0
ℹ pass 39
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 109083.61113
```

## 환경 및 어댑터

```text
✔ runtime isolation, missing settings and provider contracts (3.078997ms)
✔ public image and private report ACL, expiry, MIME, path and deletion (31.341757ms)
✔ rate limit and secure headers (3.493138ms)
✔ map loader fails safely for no key, network failure and auth rejection without network (30.25427ms)
ℹ tests 4
ℹ suites 0
ℹ pass 4
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 176.209373
```

## PostgreSQL과 PDF 동시 처리

```text
✔ 07-A reviewer reward shop runs on the server ledger; unit cost is internal and snapshotted (601.709276ms)
✔ 07-A integrity checks find real inconsistencies without changing them (341.739113ms)
✔ 07-B periods are KST, half-open, Monday weeks, with flagged partial periods (1.836695ms)
✔ 07-B KPI formulas: hand-computed counts, null for empty denominators, no double counting (1.808149ms)
✔ 07-B engine over real API records matches the hand-computed scenario (476.836688ms)
✔ 07-C business analytics: org-scoped dashboard, detail, comparison, costs and CSV export (1385.470534ms)
✔ 07-D reviewer analytics: own records only, stamp sources, monthly report and CSV (660.211257ms)
✔ 07-E admin analytics center: sections, cost permissions, budgets and quality (1004.276427ms)
✔ 07-E data quality findings appear in the work inbox without being repaired (308.104813ms)
✔ 07-F reports: snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit (7187.938329ms)
✔ 07-G access sweep: every analytics and report route by role and organization (1126.829471ms)
✔ public campaign list filters by one category or a comma list (620.641039ms)
✔ upgrade preserves records, FK and PK checks, rollback and checksum (298.090972ms)
✔ native concurrent applications, selection, review, redemption and refund (2630.962167ms)
✔ PGlite to PostgreSQL with dry run, duplicate rejection and API equivalence (4651.957635ms)
✔ independent consumers, transactional retry, failed jobs and recovery (479.165009ms)
✔ production route boundary ignores even valid development cookies (287.894008ms)
✔ hosted binding excludes seeds, inactive draft products and environment reuse (260.762748ms)
ℹ tests 18
ℹ suites 0
ℹ pass 18
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 23745.122643
```

## 루트 SPA

```text
✔ root SPA renders server records, filters venues and handles denied geolocation (3766.920259ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4140.204788
```

## PDF 캐시 수정 후 PGlite 재확인

```text
✔ 07-F reports: snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit (9204.752422ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 9571.446568
```
