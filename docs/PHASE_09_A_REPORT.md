# Phase 09-A 구현 및 검증 보고서

## Phase 10 브랜치에서 다시 확인한 운영 기반

`feature/phase-09-a-production-infrastructure`의 `1e1f970`까지 15개 커밋을 확인했다. `server/postgres.mjs`, `server/worker.mjs`와 이관 010~011이 실제로 존재한다. 누적 018까지의 일반 DB와 회원 DB 이관, 네이티브 DB 18건, 운영형 셸 1건, 단발 worker와 복원 훈련을 재실행했다. 복원 결과는 이관 18개, 표 98개, 감사 19건이다. 호스트에서 PDF·CSV 시험은 통과했으나 기본 Docker worker의 Chromium 실행은 namespace 권한 오류로 계속 차단된다.

[사후 통합 검수](PHASE_08_5_REPORT.md)에서 이전의 08.5 자료 공백과 이번 시험 결과를 구분했다. 아래는 09-A 종료 당시의 기록이다. 이후 구현과 원격 상태는 [Phase 10 결과](PHASE_10_REPORT.md)에서 확인한다.

## 기존 단계 종료 기록

2026-12-13 · 로컬 인프라 검증 통과, 출시 판정 보류

## A. 인수인계

시작 work와 GitHub main은 모두 f2952d9였다. 미커밋 변경은 없었다. git ls-remote --heads origin에서 main 외 Phase 08의 claude/modest-franklin-4zthd1과 Phase 04 브랜치만 확인했다. Phase 08 보고서의 미완 항목에는 브랜드 소개 화면, 데모 TBT, 실제 사업자 정보가 있다. 08.5 보고서, QA_RELEASE_READINESS와 QA_BUG_REGISTER, 해당 브랜치를 확인할 수 없어 P0·P1 해소 여부는 BLOCKED다. 기존 로컬 PDF의 접근 차단 안내문 출력은 임시 file URL 대신 메모리 HTML과 내장 Pretendard를 사용해 해결했다.

## B. 운영 아키텍처

[운영 구조](PRODUCTION_ARCHITECTURE.md) 기준으로 단일 출처 Node 웹·API와 별도 PG 작업자를 선택했다. 기존 Pages와 개발 빌드에 운영 루트 빌드를 추가했다. 개발 계정, 가상 카탈로그, 세션과 쓰기는 운영에서 차단한다. 인증 후 업무 화면은 코드만 포함하며 실제 로그인이 가능한 상태는 아니다. [배포](DEPLOYMENT_GUIDE.md)와 [보안](PRODUCTION_SECURITY_BASELINE.md)을 참조한다.

## C. DB

- 파일 PGlite 기존 자료 업그레이드 및 실제 PG 17.12의 빈 스키마, 009→011 보존, 재실행, 체크섬 불일치 거부, PK·FK 및 롤백을 검증했다. 기존 SQL 001~009를 수정하지 않았다.
- 동일 신청 두 건 중 하나만 수락, 동일 선정과 리뷰 승인 재시도 시 효과 한 번, 마지막 재고 두 요청 중 하나 성공, 동시 취소 후 재고 1과 잔액 3 복구 및 원장 세 행을 확인했다. 역할·조직 격리와 감사, 통계·보고서는 Phase 07을 두 엔진에서 실행했다.
- 실제 PGlite 시나리오를 PG로 옮겨 dry-run 후 빈 상태, 중복 거부, 커밋 후 캠페인 API 일치를 확인했다. 대량 운영 이관은 범위 밖이다.
- 새 로컬 원본과 별도 복구 DB에서 pg_dump와 pg_restore를 실행했다. 이력 11개와 이관 범위 60개 테이블 건수, 감사 19건과 ID 요약, 두 계정의 잔액 2·7, 재고와 이동 합계 5가 일치했다. 복구 후 API가 목록을 반환했다. [복구 절차](BACKUP_RESTORE_GUIDE.md)

## D. 외부 서비스

[연결 상태표](INTEGRATION_STATUS.md)와 [작업자 설계](WORKER_ARCHITECTURE.md) 참조. 로컬 파일과 PostgreSQL은 실제 I/O, 이메일은 로컬 outbox, 결제는 모의 계약, OAuth와 실서비스는 미활성이다. 토스의 확인 결과나 이메일 발송 영수증을 가짜로 저장하지 않는다. 관리형 Supabase, 결제, 인증, 메일, 지도 SDK 실접속과 원격 모니터링은 미검증이다.

## E. 실행과 증빙

[테스트명·집계와 성능 원문 발췌](PHASE_09_A_TEST_RESULTS.md). 기존 회귀 39개, 인프라 4개, PG 18개, 운영 브라우저 1개는 모두 통과했다. 일부 시나리오는 DB를 바꾸어 다시 실행했다. 각 집계에서 실패·건너뜀은 0이다.

| 명령 또는 확인 | 판정 |
|---|---|
| npm ci (컨테이너), npm run typecheck, npm run build:phase02, npm run build:production, npm run check:public | PASS. 가짜 비밀값 카나리 및 정규식 확인. 전체 Git 이력 포렌식은 미실행 |
| 임시 소스 사본에서 npm run build, PORT=3399 node scripts/serve.mjs 및 Chromium 홈 시연 | PASS. /STAMPY/ 카드·데모 표시와 콘솔 예외 확인. 추적된 공개 산출물은 그대로 유지 |
| PORT=3398 APP_ENV=test node server/start.mjs | PASS. 메모리 DB와 두 캠페인, health 확인 |
| STAMPY_CHROME=/usr/bin/chromium node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,admin-browser,business-browser,analytics-browser,reviewer-browser,phase08-browser}.test.mjs | PASS 39. 성능 표본 캠페인 151개, 신청 3003개 |
| npm run test:infra, npm run test:pg, npm run test:hosted | PASS 4, 18, 1. PG 실습 셸에서 실행. PDF 캐시 변경 후 07-F도 별도 재통과 |
| node scripts/migrate.mjs, node scripts/data.mjs inspect 및 export·dry-run·import, node scripts/backup-drill.mjs | PASS. [재현 절차](POSTGRESQL_MIGRATION_GUIDE.md) |
| npm run diagnose, npm run worker -- --once, 두 node server/worker.mjs --once 프로세스 병행 | PASS. 누적 작업 5개, 키 5개, 시도 합계 5회, 완료 5개. 별도 자동 테스트는 SKIP LOCKED, 롤백 후 복구와 3회 실패를 검증 |
| docker compose up -d --wait db, docker build 기본 및 --target worker, 로컬 staging 컨테이너 | PASS. 별도 로컬 DB와 하루짜리 자체 발급 인증서로 TLS 이름 검증. 수동 이관, 작업자 --once, scripts/health.mjs, /my 루트 셸 확인 |
| Docker worker Chromium | BLOCKED. chromium-sandbox 추가 뒤에도 namespace 생성 EPERM. 권한 완화 없이 호스트 Chromium에서 PG 작업자와 실제 다운로드·한글·페이지 검증 통과 |
| 최신 공급자 문서 사이트 직접 확인 | BLOCKED. 프록시 403. 확인한 공식 저장소와 추가 확인 범위는 가입 안내에 명시 |
| GitHub Actions 원격 실행, 운영·외부 테스트 프로젝트 | NOT RUN. 수동 워크플로만 작성 |

## F. 사용자 준비 사항

지금은 가입이나 결제가 필요 없다. 후속 승인 시 [종합 등록 안내](EXTERNAL_SERVICE_SETUP_GUIDE.md) 순서로 전용 DB와 호스팅·인증을 먼저 준비하고 필요 기능별 서비스와 발송 도메인을 분리한다. [환경 변수](ENVIRONMENT_VARIABLES.md) 참조. 가격, 환불·심사 조건은 미정이다.

## G. 비용 및 외부 작업

Git 읽기, 공식 문서·공개 저장소 조회, 공개 패키지와 컨테이너 이미지 다운로드를 수행했다. 실제 외부 업무 API, 발송, 결제, 가입, 계약, 프로젝트 생성, 도메인 구매, 사용자 정보 수집, 운영 DB 변경 및 배포는 없었다. 외부 서비스 신규 결제는 0원이며 기존 클라우드 실행 자원 사용료는 별도 청구 정보를 확인하지 않았다.

## H. Git

feature/phase-09-a-production-infrastructure에 로컬 커밋했다. 전체 파일은 `git diff --name-status f2952d9 1e1f970`, 변경 단위는 `git log --oneline f2952d9..1e1f970`로 확인한다. [진행 기록](PHASE_09_A_PROGRESS.md)에 기준 커밋을 남겼다. 원격 푸시·main 병합·배포는 하지 않았다.

## I. Phase 09-B 인계

server/contracts.d.ts와 server/providers.mjs에서 비활성 인증 포트를 시작점으로 사용한다. accounts.auth_subject와 외부 provider·subject의 유일 매핑, 내부 ID, account_roles·memberships·admin_role_assignments의 서버 검증이 필요하다. 클라이언트가 역할을 부여하지 않도록 한다. 기존 dev_sessions를 승격하지 않는다. 새 서버 세션과 폐기·회전, 이메일 검증, OAuth 리디렉션과 state, CSRF 및 동의 이력을 별도 구현한다. 로그인 후에만 명시적으로 허용한 API를 단계별로 연다. 08.5 검수, 관리형 DB 노출 정책, 실제 공급자 계약 검증, Chromium 호스트 선정과 모니터링은 남은 출시 조건이다. 이번 작업에는 가입·주문·실결제 구현이 없다.
