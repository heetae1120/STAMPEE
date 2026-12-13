# 로컬 통합 동선과 복원 기록

2026-12-13 · 격리된 PostgreSQL, GoTrue, 로컬 메일함, Mock PG와 Chromium을 사용했다. 같은 시나리오의 단계들을 실제 브라우저, HTTP API와 DB 대조로 나누어 검증했다. 8개 동선을 각각 하나의 브라우저 세션에서 끝까지 재생한 결과는 없다.

## 실행 절차와 결과

[README](../README.md)의 회원 실습 준비 후 사용한다. 호스트의 Chromium·Poppler와 로컬 Docker 접근이 필요하다. 회원 실습에서는 일반 DB의 DATABASE_URL 등을 상속하지 않는다. 각각 새 시험 스키마를 사용한다. 일반 DB 명령은 [별도 셸 준비](POSTGRESQL_MIGRATION_GUIDE.md)를 따른다.

```bash
export STAMPY_CHROME=/usr/bin/chromium
npm run typecheck
npm run build:production
npm run build:phase02
npm run check:public
npm run test:infra
node --env-file=.stampy-local/auth.env scripts/migrate.mjs
node --env-file=.stampy-local/auth.env scripts/diagnose.mjs
npm run test:auth
node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,admin-browser,business-browser,analytics-browser,reviewer-browser,phase08-browser}.test.mjs
npm run test:release-readiness
npm audit --json
```

```bash
# 일반 시험 DB 전용 셸. 55432의 stampy_test와 로컬 자격 증명을 준비한 뒤 실행한다.
export APP_ENV=test STAMPY_CHROME=/usr/bin/chromium
npm run db:migrate
npm run test:pg
npm run test:hosted
npm run worker -- --once
npm run backup:drill
```

- 운영 빌드 210 KiB 진입 파일과 JS 39개, Phase 02 빌드 223 KiB와 JS 51개를 확인했다. `npm run build`는 별도 복사본에서 실행했다. 47경로 셸과 데모 noindex를 확인했다. 기존 Pages 결과물은 바꾸지 않았다.
- 종합 명령에 포함된 개별 실행 스크립트는 `test:seo`, `test:marketing`, `test:commercial-e2e`, `test:release-security`, `test:release-load`, `test:release-pdf`다. 개별 재실행은 합산하지 않았다. 로컬 복원 검사는 stampy-auth-identity-db-1 컨테이너와 55433의 stampy_test_identity에 한정한다.
- 기존 6+29+18+1+39건 통과, 신규 13건 통과, 실패·취소·생략 0건이다. 기존 중복 제목 12개를 제외하면 총 94개다. 자세한 목록은 [최종 시험 증빙](PHASE_11_EVIDENCE.md)을 참조한다. 별도 컨테이너 점검은 [실패](PDF_WORKER_VALIDATION.md)했다.

추가 재검사에서 `node --test --test-concurrency=2 tests/{phase06,admin-browser}.test.mjs` 9건과 `npm run test:hosted` 1건이 통과했다. 별도 제한 셸의 브라우저 단독 실행은 정리 대기 중 중단했고, Chromium 실행이 가능한 환경의 전체 검사를 기준으로 삼았다.

## 단계별 근거

| 시나리오 | 로컬 관찰과 검사 위치 |
|---|---|
| A 리뷰어 | release-browser에서 홈 유입·동의·탐색, auth 브라우저와 release-e2e에서 가입·확인·로그인·프로필과 신청 저장, 전환 1회 확인 |
| B 브랜드 | 사업자 소개 화면과 유입, 로컬 가입, 합성 증빙과 MFA 승인, 상품·검토·견적·Mock 승인과 공개. auth-commerce에서 권리·예약·중복 소비 검사 |
| C 운영 | 신청 3, 후보 2, 최종 선정 2, 체험·검수·보완과 재제출, 승인 1, 스티커 1, 스탬프와 교환 1, 다른 선정자의 일정·노쇼를 처리 |
| D 보고서 | 종료 스냅샷의 승인 수 1, CSV 제목과 PDF 형식, 다운로드 2회, 07-F의 조직별 제한·추천·복제 이력. 실제 다음 유료 캠페인은 생성하지 않음 |
| E 환불 | 부분 환불과 정산, 별도 auth-commerce에서 전액·과다·동시 요청과 PG 성공 후 DB 실패·복구 대조 |
| F 개인정보 | 신청 접근 거부, 타 조직 제한, 롤백 후 denied 이력, 열람 요청과 동의 철회 후 신청 집계 소멸 |
| G 마케팅 | 브라우저 최초와 다음 화면의 누적 조회 1·2, 철회 후 0. 최초와 최근 출처·견적·승인·환불을 대조. Mock은 internal_only, 광고 전송 없음 |
| H 장애 | 공통 작업 처리 중 DB 오류, 저장점 복원, 다음 실행의 두 소비자 중 한 번 완료, 3회 실패 후 격리. 결제·보상 재시도는 독립 검증. 실제 호스팅 프로세스 장애 훈련은 대기 |

## 백업과 복원

1. 일반 DB의 `backup:drill`에서 서로 분리한 원본과 복원본을 사용했다. 이관 21개, 비교 대상 테이블 98개, 감사 행 19개와 지갑 잔액·재고 이동을 대조했다.
2. `tests/helpers/recovery.mjs`는 유료 흐름을 통과한 합성 자료의 전용 스키마를 pg_dump로 내보내 새 DB에서 pg_restore로 복원한다. 최종 측정에서 655,296바이트 덤프와 대조를 포함한 소요 시간은 6,032ms였다. 원본과 복원본의 비어 있지 않은 26개 대상 테이블별 행 수와 금액, 선정 수, 견적 스냅샷 집계 지문을 대조했다. 별도 임시 복원 DB는 확인 후 정리한다.
3. 회원 5, 조직·소속·구매 권리 각 1, 사업자 심사 1, 캠페인 1, 가격 버전 3, 주문·승인·환불·정산 각 1이었다. 승인 53,900원에서 환불 1,000원과 수수료 900원을 뺀 모의 입금액은 52,000원이었다. 최종 스탬프 0, 재고 1과 이동 합계 1이 같았다. 동의, 감사, 증빙 참조, 보고서 및 렌더 기록도 비교했다.
4. 실습 DB 내부의 앱 회원 정보와 비공개 객체 참조를 복원했다. 별도 Auth 스키마·객체 원본, 암호화 키 복구, 다른 리전, 장애 전환, 운영 RTO·RPO는 추가 검증이 필요하다. [복구 절차](LAUNCH_RUNBOOK.md)를 따른다.
