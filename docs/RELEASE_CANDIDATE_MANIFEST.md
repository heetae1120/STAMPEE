# STAMPY · 비활성 출시 후보 명세

## Phase 13 검수 기준

- 시작 `6860d0b9ab4aa8fb8c2d7eac266e7f7aa277b46f`, 코드·테스트 동결 `b767622822bb41c450d2fed01a8093364dd8144e`, 브랜치 `feature/phase-13-production-readiness`. 문서 전용 커밋은 이후 기록이다.
- Node 24.22.3, Chromium 156.0.8078.79 Linux headless, PostgreSQL 17, GoTrue v2.177.0. 마이그레이션 025–029 신규 적용. Docker web 및 worker-paged 로컬 이미지. 버전·빌드는 [검수표](FINAL_INDEPENDENT_QA_REPORT.md)를 참조한다.
- 로컬 실행은 별도 실습 DB 두 개를 사용한다. `npm run auth:prepare`로 실습 설정을 준비한 뒤 compose.auth.yaml로 별도 프로젝트를 시작한다. identity-db는 55433, GoTrue는 59999, 일반 실습 PostgreSQL은 55432다. APP_ENV=test, STAMPY_CHROME과 선택한 실습 컨테이너 STAMPY_LAB_CONTAINER를 지정한다. 로컬 데이터와 키를 커밋하지 않는다.
- `docker build --target web -t stampy:13-web .`, `docker build --target worker-paged -t stampy:13-paged .`로 재현한다. 이번 빌드에서 CA는 BuildKit secret proxy_ca로 공급했다. `STAMPY_PAGED_IMAGE=stampy:13-paged npm run test:rc-pdf`에는 pdftotext, pdfinfo, pdffonts와 pdfimages가 필요하다.
- 배포 아티팩트, main 병합, GitHub Release, 태그, 원격 작업자 실행 및 외부 서비스 프로젝트 생성은 이 후보의 범위 밖이다. 이전 11.5 기준은 아래에 보존한다.

## 11.5 이력

- 인수 기준은 feature/phase-11-commercial-readiness의 `306caf0ffa46feddc21e5872ee49b520e92b7f98`다.
- 후보 브랜치는 `feature/phase-11-5-release-candidate`다. **소스·시험 동결 SHA는 `d11196ba90b40d324e77d752070831d66474981b`**다. 이후 커밋은 결과 문서용이다. 최종 문서 포함 SHA는 Git의 브랜치 끝과 전달 보고에서 확인한다.
- 현재 상용 승인은 없다. main 병합, 강제 푸시, 태그·공개 Release, 운영 배포는 범위 밖이다.
- Node 24.22.3, React·TypeScript·esbuild, PostgreSQL 17, 실습 GoTrue v2.177.0, 로컬 Chromium·Poppler 및 Docker Compose v2로 확인했다. 앱 마이그레이션은 기존 001~021과 신규 022_delivery, 023_vouchers, 024_decisions다. 이전 SQL을 변경하지 않았다.

## 재현

프로젝트 루트에서 시작한다. 새 로컬 실습을 위한 절차다. 기존 DB가 있다면 이전 암호와 환경 바인딩을 보존한다. 검증 회차에는 이미 준비된 컨테이너와 설치본을 사용했다.

```bash
npm ci
export STAMPY_CHROME=/usr/bin/chromium
npm run auth:up
curl --fail --retry 15 --retry-delay 2 --retry-connrefused http://127.0.0.1:59999/health
node --env-file=.stampy-local/auth.env scripts/migrate.mjs
npm run typecheck
npm run build:production
npm run build:phase02
npm run check:public
npm run test:infra
npm run test:auth
node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,admin-browser,business-browser,analytics-browser,reviewer-browser,phase08-browser}.test.mjs
npm run test:seo
npm run test:marketing
npm run test:release-pdf
npm run test:release-readiness
npm run test:rc
node --env-file=.stampy-local/auth.env scripts/diagnose.mjs
```

다른 셸에서 [일반 DB 준비](POSTGRESQL_MIGRATION_GUIDE.md)에 따라 APP_ENV=test와 55432 전용 DATABASE_URL을 설정한다. 인증 실습은 55433 DB와 59999 GoTrue를 사용한다. 외부 URL을 주입하지 않는다.

```bash
export STAMPY_CHROME=/usr/bin/chromium
npm run db:migrate
npm run test:pg
npm run test:hosted
npm run worker -- --once
npm run diagnose
npm run backup:drill
```

기본 공개 데모는 변경하지 않는다. 운영형 산출물은 dist, 로컬 개발용은 .stampy-local/web이고 둘 다 커밋하지 않는다. `npm run auth:start`로 인증 실습 서버만 실행한다. [최초 관리자와 안전한 등록](OWNER_INITIAL_SETUP_GUIDE.md)을 참고한다.

## 이미지와 동결 산출물

```bash
docker build --target web -t stampy:115-web .
docker build --target worker-paged -t stampy:115-paged .
npm run test:rc-pdf
```

이번 환경에서는 [빌드 인증서 마운트와 격리 옵션](PDF_WORKER_VALIDATION.md)을 사용했다. 최종 빌드에서 web 이미지 ID는 `6a138501b6ab237d197690f53ad4387b6f5abd7ebab1c51a1ad564adfd80ccaa`, worker-paged는 `80452492820d2759cb777482ddba7577ba179c069fb69f5c80369fefeea1fcdd`다. 두 이미지 모두 node 사용자다. 로컬 ID는 레지스트리 배포 주소나 재빌드 일치 보증이 아니다. 기존 worker 대상은 진단용으로 보존했다. 대상 호스팅 검증은 미실행이다.

운영 웹은 `npm start`, 작업자는 `npm run worker`가 진입점이다. 아직 실행 승인 대상이 아니다. `.env.production.example` 및 `.env.staging.example`에는 실제 값을 넣지 않는다. [환경 변수](ENVIRONMENT_VARIABLES.md)와 [운영 차이](PRODUCTION_ACTIVATION_GAPS.md)를 먼저 확인한다.

## 빈 환경과 복구

- 신규 프로젝트의 빈 DB, TLS verify-full, 서버 전용 키, 동일 HTTPS origin 및 MFA를 준비한다. 승인된 대상의 마이그레이션은 scripts/migrate.mjs가 명시한 환경 확인을 요구한다. 웹과 워커 시작은 체크섬과 환경 바인딩을 검사한다.
- 실습 identity_runtime, seed·시험 조직·샘플 상품·개발 세션·거래·이벤트를 운영에 이관하지 않는다. 기본 비활성 상품 정의와 시험 정책 본문을 점검한다. 실제 고지·약관·승인된 가격·세금과 보상 한도를 확인한 뒤 새 버전을 등록한다.
- [복원 훈련](FINAL_RECOVERY_DRILL.md), [중지 절차](LAUNCH_RUNBOOK.md), [상용 승인표](COMMERCIAL_ACTIVATION_CHECKLIST.md), [QA](FINAL_INDEPENDENT_QA_REPORT.md)가 인수 자료다. 결과를 검토할 때 단독 테스트와 종합 테스트의 중복을 제거한다.
