# 최종 자동 시험 증빙

2026-12-13 · 로컬 합성 데이터. Node v24.22.3, npm 11.19.1, Chromium 156.0.8078.79, PostgreSQL 17.12, GoTrue v2.177.0과 PGlite를 사용했다. [실행 절차](FINAL_E2E_REPORT.md)와 [제한된 부하 측정](FINAL_PERFORMANCE_REPORT.md)을 함께 읽는다.

명령별로 한 번씩 통과한 Node test 출력을 추출했다. 추가 재검사는 [동선 보고서](FINAL_E2E_REPORT.md)와 [결함 대장](PHASE_11_BUG_REGISTER.md)에 따로 적었다. 동일 시험을 디버깅하거나 재검증한 횟수는 더하지 않았다. 원문 로그의 임시 경로, 인증·회원·주문 정보와 데이터베이스 파일은 보관하지 않는다. 표의 명칭은 문장 부호만 정리했다.

| 명령 | 실행 | PASS | FAIL | skip | cancel | 전체 ms |
|---|---:|---:|---:|---:|---:|---:|
| test:infra | 6 | 6 | 0 | 0 | 0 | 309.591572 |
| test:auth | 29 | 29 | 0 | 0 | 0 | 270803.701496 |
| test:pg | 18 | 18 | 0 | 0 | 0 | 77818.243913 |
| test:hosted | 1 | 1 | 0 | 0 | 0 | 12783.678899 |
| Node 회귀 14파일 | 39 | 39 | 0 | 0 | 0 | 188535.595086 |
| test:release-readiness | 13 | 13 | 0 | 0 | 0 | 296694.880895 |

기존 명령 기준 93건, 추가 13건이 통과했다. 기존에는 PostgreSQL 묶음과 일반 회귀에 같은 제목이 12개 있다. 제목 기준으로 한 번씩만 세면 기존 81건과 신규 13건으로 94건이다. 빌드, 백업, docker smoke, 수동 확인, 브라우저 너비별 표본은 별도로 관리한다. [실패 및 미검증 기록](PHASE_11_BUG_REGISTER.md)을 참조한다.

## test:infra

| PASS 항목 | ms |
|---|---:|
| runtime isolation, missing settings and provider contracts | 3.918859 |
| public image and private report ACL, expiry, MIME, path and deletion | 92.566607 |
| rate limit and secure headers | 5.160421 |
| map loader fails safely for no key, network failure and auth rejection without network | 46.819298 |
| Production rejects Mock and exposes no payment methods even with all flags set | 3.286616 |
| Toss TEST transport shape, redirect safety, status and environment isolation without network | 36.345405 |

## test:auth

| PASS 항목 | ms |
|---|---:|
| Mobile Chromium verifies reviewer recovery, brand onboarding and administrator MFA | 60645.929384 |
| Chromium A–J • real identity, order UI, concurrent requests, cancellation and settlement | 32835.768576 |
| No automatic sale seeds, append-only offers and stale editor protection | 6217.526792 |
| KRW fractions, tax modes, option units, exact coupon, stale or duplicate selections | 5690.924492 |
| Immutable order quote, organization boundaries, idempotency, cancel and expiry | 6196.42296 |
| Confirmation race, early, duplicate, forged and reversed status hints, server proof only | 7075.267171 |
| Post-approval database failure, network loss, campaign change and recovery without charging twice | 5878.346646 |
| One assigned purchase, separate reservation, automatic single consumption and capacity guard | 11290.010816 |
| Distinct refund requests on separate PostgreSQL connections reserve the same balance only once | 5081.221001 |
| Concurrent partial refund reservation, replay, stale approval, remaining total, tax request and reversal | 4792.336237 |
| After PG refund, rollback internal writes and recover by worker lookup, never cancel again | 6156.48384 |
| Reconcile settlement snapshots, duplicate import, permission, outbox, statement variance, KST metrics | 4342.104353 |
| Independent PostgreSQL transactions compete for final brand coupon, release, reprice and deny IDOR | 4756.97668 |
| Expiry race skips inflight approval, confirmed failure frees order, MFA and CSRF boundaries | 5344.672132 |
| Explicit retry checks unchanged balance and reuses original operation after loss before PG commit | 5252.607737 |
| Organization owner, secure raster, versioned manual decisions, inbox, protection and claims | 8047.888312 |
| Synthetic provider contract, timeout, closed, mismatch and mock isolation | 2.979568 |
| Personal scope, encrypted requests, response history, publish and repeat consent | 5860.062287 |
| Retention preview for nine categories, hold, dry run drift, approval and duplicate execution | 4684.989471 |
| Verified organization still needs approval and channel checks, limited applicant fields and delivery scope | 9135.532017 |
| kakao mock OAuth code flow, explicit linking and replay rejection | 3486.645999 |
| naver mock OAuth code flow, explicit linking and replay rejection | 2562.305079 |
| Mobile owner submits evidence and administrator manually approves the downloaded certificate in Chromium | 20387.664479 |
| GoTrue signup, verification, origin, limits and session lifetimes | 5100.313515 |
| Password reset, account changes, marketing and withdrawal | 10776.508194 |
| MFA bootstrap and role revocation, step-up, suspension and expiry | 6529.748698 |
| Pending organization drafts, isolation, invite redemption and withdrawal review | 6188.968273 |
| Verified test fixture → campaign → review and rewards, admin and business reports | 9060.687891 |
| Insecure hosted configuration rejected and __Host cookie attributes enforced | 1.315341 |

## test:pg

| PASS 항목 | ms |
|---|---:|
| 07-A reviewer reward shop runs on the server ledger, unit cost is internal and snapshotted | 3179.172238 |
| 07-A integrity checks find real inconsistencies without changing them | 1505.288262 |
| 07-B periods are KST, half-open, Monday weeks, with flagged partial periods | 2.23638 |
| 07-B KPI formulas · hand-computed counts, null for empty denominators, no double counting | 3.372773 |
| 07-B engine over real API records matches the hand-computed scenario | 3025.477786 |
| 07-C business analytics · org-scoped dashboard, detail, comparison, costs and CSV export | 4953.619166 |
| 07-D reviewer analytics · own records only, stamp sources, monthly report and CSV | 2169.571781 |
| 07-E admin analytics center · sections, cost permissions, budgets and quality | 3554.295191 |
| 07-E data quality findings appear in the work inbox without being repaired | 2029.721532 |
| 07-F reports · snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit | 17655.608124 |
| 07-G access sweep · every analytics and report route by role and organization | 6999.499665 |
| public campaign list filters by one category or a comma list | 2249.365321 |
| upgrade preserves records, FK and PK checks, rollback and checksum | 1828.119919 |
| native concurrent applications, selection, review, redemption and refund | 10269.095841 |
| PGlite to PostgreSQL with dry run, duplicate rejection and API equivalence | 13222.212789 |
| independent consumers, transactional retry, failed jobs and recovery | 1142.523799 |
| production route boundary ignores even valid development cookies | 868.613543 |
| hosted binding excludes seeds, inactive draft products and environment reuse | 733.372453 |

## test:hosted

| PASS 항목 | ms |
|---|---:|
| root SPA renders server records, filters venues and handles denied geolocation | 11789.959329 |

## Node 회귀 14파일

| PASS 항목 | ms |
|---|---:|
| admin console sections render for each role on desktop and mobile in Chromium | 49917.535474 |
| analytics, reports and the local reward shop render from server data on desktop and mobile | 32438.533531 |
| desktop and mobile business portal in Chromium | 23785.16937 |
| full flow · apply → select → review → approve grants stamps and sticker exactly once | 4828.35248 |
| changes requested lets the member resubmit, rejection does not | 4833.254602 |
| redemption · balance, idempotency, stock, per-user limit, refund | 2525.225883 |
| quota and role checks on selection | 10047.499158 |
| closed and upcoming campaigns refuse applications | 1363.458927 |
| only verified and approved venues reach the public map, demo venues stay in demo preview | 3890.964602 |
| map filters · region from data, venue type, search, area bounds and distance | 380.469134 |
| partner inquiry · validation, idempotent retry and duplicate guard | 1545.0316 |
| older saved demo data is migrated without losing anything | 996.308316 |
| Phase 02 HTTP + persistent PostgreSQL lifecycle, isolation and business rules | 11569.976866 |
| Phase 03 business lifecycle, pricing, reports and tenant boundaries | 10020.791648 |
| Phase 04 recommendation, reviewer lifecycle, growth, support and privacy | 11193.119069 |
| 06-A roles, server-side permission guard and dashboard | 9073.670345 |
| 06-B work inbox derives items from records, filters by permission and stores triage safely | 6117.098195 |
| 06-B campaign and review decisions from the inbox reuse the existing award path once | 6380.458923 |
| 06-C stamp ledger, reward inventory and redemption, support notes and disputes | 3050.790282 |
| 06-D CMS publishes plain-text snapshots and settings are whitelisted and versioned | 2746.197041 |
| 06-E role management blocks self-elevation and last SUPER_ADMIN removal, audit log is filterable and exports safely | 3426.109588 |
| 06-F automation only flags work and sends one reminder, it never decides or changes records | 3631.717122 |
| 06 integration · every console route is denied without its permission and allowed with it | 3334.302734 |
| 07-G analytics stay responsive on a larger data set | 18398.637245 |
| 07-A reviewer reward shop runs on the server ledger, unit cost is internal and snapshotted | 4272.521939 |
| 07-A integrity checks find real inconsistencies without changing them | 2207.467961 |
| 07-B periods are KST, half-open, Monday weeks, with flagged partial periods | 2.449891 |
| 07-B KPI formulas · hand-computed counts, null for empty denominators, no double counting | 1.63269 |
| 07-B engine over real API records matches the hand-computed scenario | 2400.207758 |
| 07-C business analytics · org-scoped dashboard, detail, comparison, costs and CSV export | 4454.791294 |
| 07-D reviewer analytics · own records only, stamp sources, monthly report and CSV | 3935.324887 |
| 07-E admin analytics center · sections, cost permissions, budgets and quality | 7079.996211 |
| 07-E data quality findings appear in the work inbox without being repaired | 5078.288276 |
| 07-F reports · snapshots, real PDF, CSV, org isolation, limits, recommendations and clone audit | 39089.151293 |
| 07-G access sweep · every analytics and report route by role and organization | 7596.49894 |
| home, discovery, detail and stamp feedback use server data | 7800.323207 |
| public campaign list filters by one category or a comma list | 6906.726768 |
| reviewer workspace and discovery on desktop and mobile Chromium | 29383.248766 |
| Phase 03 file database upgrades in place and preserves existing stamp balances | 18424.665249 |

## test:release-readiness

| PASS 항목 | ms |
|---|---:|
| optional local measurement, allowlisted first/last source, account binding, revocation and isolation | 4718.573983 |
| Mock payment retry, partial refunds and analytics stay transactionally deduplicated and internal | 4963.728685 |
| Chromium · discovery, first page view, keyboard, route changes, consent and role pages at seven widths | 142283.088374 |
| A–H · opt-in → verified organization, selection, rewards, reports, partial reversal, settlement, independent PostgreSQL restore | 29289.471379 |
| bounded loopback load and transactional replay on native PostgreSQL | 36435.984458 |
| parallel sandboxed Chromium renders multi-page Korean tables, bars and wrapped URLs | 9835.593001 |
| 018 upgrade preserves records and PostgreSQL rejects a negative closing ledger balance | 2504.847635 |
| consent choices, public health, restricted diagnostics, origin and rollback-safe audit | 16523.50684 |
| new business pauses preserve order recovery, history and refunds | 11523.781705 |
| worker rollback after write, release on restart, duplicate enqueue, retry and dead letter | 2845.818553 |
| dashboard reads may overlap while manager suspension and logout stay fenced | 6532.708866 |
| anonymous HTML, canonical inventory and conditional structured data follow actual publication | 12995.988804 |
| CMS publish permission, safe SEO snapshots, scheduling and expiry | 9376.260621 |
