# 국내 9단계 웹·작업자 배포와 복구 절차

**현재 상태는 배포 차단이다.** Render의 Blueprint 동기화는 최초 배포와 유료 서비스 생성을 유발할 수 있다. 이 단계에서는 로컬 이미지와 검사 코드까지만 실행한다. 자동 배포 해제만으로 최초 생성이나 환경변수 변경 시의 재시작을 막을 수 없다. 아래 외부 작업은 비용, 대상 환경, DB 작업, 발송, 배포를 각각 승인한 뒤 진행한다.

## 환경 경계

| 대상 | 데이터와 인증 | 배포 경계 |
| --- | --- | --- |
| 로컬 | Node.js 24, 분리된 PostgreSQL 17·GoTrue, 내부 메일함 | 개발·테스트 전용. 복원 연습 DB는 작업자 금지 |
| 소유자 카카오 시험 | 기존 소유자 전용 서버·프로젝트·키 | 기존 설정 유지. 새 템플릿 연결 금지 |
| 외부 초대 베타 | 새 전용 Supabase DB·Auth·Storage, 승인된 Resend 발신자와 수신 허용 목록 | 새 Render 웹 1개와 작업자 1개, `APP_ENV=staging`, 초대·무료 모집만 허용 |
| 향후 정식 운영 | 별도 DB·Auth·키·도메인·운영 정책 필요 | 이 템플릿이 `production`을 거부한다 |

Render 후보는 [Starter 두 인스턴스](https://render.com/pricing)다. Singapore 리전은 검토용 값이다. 데이터 국외 이전, Supabase 리전과 네트워크, 자원 한도 및 최신 월 비용을 승인 전에 확인한다. [Blueprint 사양](https://render.com/docs/blueprint-spec)과 [Docker 빌드 환경](https://render.com/docs/docker)에서 서비스 유형, 빌드 인수, 수동 배포, 환경변수 참조 지원도 대조한다. 로컬 YAML 파싱과 Docker 실행으로 Render의 실제 수락 여부는 확인할 수 없다.

## 외부 연결이 없는 검증

Node.js 24와 Docker BuildKit에서 저장소 루트 기준으로 실행한다. 승인값이 비어 있는 검사와 두 시작 명령은 `BLOCKED`와 종료 코드 1이 정상이다. 네트워크가 필요한 이미지·의존성 다운로드 이외에 서비스 접속은 없다. 프록시 CA가 필요하면 로컬 빌드에만 BuildKit 비밀 마운트 `--secret id=proxy_ca,src="$CODEX_PROXY_CERT"`를 추가한다.

```sh
npm ci
node --test tests/kr9-deploy.test.mjs
npm run check:deployment
docker build --build-arg RENDER_GIT_COMMIT="$(git rev-parse HEAD)" -t stampy:kr9-web .
docker build --build-arg RENDER_GIT_COMMIT="$(git rev-parse HEAD)" -f deploy/render-worker.Dockerfile -t stampy:kr9-worker .
docker run --rm --read-only --network none stampy:kr9-web node scripts/kr9-deploy.mjs web
docker run --rm --read-only --network none stampy:kr9-worker
docker run --rm --read-only --network none --tmpfs /tmp:rw,noexec,nosuid,size=128m stampy:kr9-worker node scripts/pdf-check.mjs
```

두 이미지는 비관리자 `node`로 실행한다. 웹은 컴파일 결과·정적 파일과 서버용 데이터만 남기고 작업자는 프런트 빌드 없이 WeasyPrint와 한글 글꼴을 사용한다. 컨테이너 파일시스템에 회원 데이터나 증빙을 보존하지 않는다. 빌드 인수에는 커밋 SHA만 명시하고 키는 Dockerfile의 ARG·ENV·COPY에 추가하지 않는다.

## 별도 승인 뒤 준비

1. [외부 등록 항목](EXTERNAL_SETUP_REQUIRED.md)을 확인한다. 새 프로젝트의 Supabase Auth 직접 가입·자동 인증·익명 인증을 끄고 이메일 방식을 켠다. `stampy` 스키마는 Data API 노출 목록에서 제외한다. `stampy-private` 버킷 공개 접근과 익명·일반 회원 직접 접근을 차단하고 증빙 권한을 별도 검수한다. Resend 발신 도메인과 웹훅 서명, 허용 수신자, 실제 수신 결과 및 약관 버전 승인 기록을 준비한다. 사용자 주소와 키는 저장소·티켓·로그에 기록하지 않는다.
2. **DB 작업은 별도 1회 세션에서 수행한다.** 신규 베타의 프로젝트 식별자와 연결 호스트를 대조하고 백업 및 별도 DB 복원 검증을 먼저 완료한다. 새 전용 `stampy` 스키마와 비소유자 로그인 역할 `stampy_runtime`을 준비한다. 역할에 다른 역할 멤버십·관리 권한·RLS 우회 권한을 주지 않는다. 승인된 스키마 소유자 연결을 일시적으로 `DATABASE_URL`에 주입하고 `APP_ENV=staging`, `DATABASE_SCHEMA=stampy`, `DATABASE_SSL_MODE=verify-full`, `APP_BASE_URL`에 승인된 HTTPS 원점을 설정한다. 이 세션에서는 초대·무료 모집·외부 공급자 활성 설정을 가져오지 않는다. `APPROVE_MIGRATION=staging npm run db:migrate`로 신규 001~037 또는 검증된 034 사본의 035 → 036 → 037을 확인한다. 035는 보상 배송, 036은 무료 모집, 037은 운영 오류 집계다. 소유자로 `scripts/identity-grants.sql`까지 적용하고 세션과 일시 자격증명을 폐기한다. 실제 소유자 시험 DB에는 실행하지 않는다.
3. `deploy/render-private-beta.yaml`을 별도 Blueprint로 검토한다. 기존 서비스·환경 그룹과 이름이 겹치면 중단한다. 대상 브랜치는 `feature/kr-stage-9-infrastructure`로 제한한다. PR 미리보기와 자동 배포는 끄고 Blueprint 자동 동기화도 대시보드에서 끈다. 신규 호스트가 배정되기 전에는 승인 기록을 만들 수 없다. 최초 생성 승인이 있더라도 호스트 확정 전에는 시작 차단 상태를 유지한다.
4. `.env.private-beta.example`에 빈 값으로 표시된 항목을 Render의 비공개 변수로 등록한다. `APP_BASE_URL`은 웹의 실제 `RENDER_EXTERNAL_URL`과 같은 HTTPS 원점이다. `DATABASE_URL`은 해당 Supabase의 `postgres` DB와 런타임 역할만 사용한다. 직접 연결 사용자는 `stampy_runtime`, 풀러 사용자는 `stampy_runtime.<프로젝트 참조>`다. URL 쿼리·프래그먼트는 허용하지 않는다. 세션 키와 암호화 키는 서로 다른 난수로 발급하고 복구용 금고에 별도 보관한다. 두 프로세스는 같은 프로젝트와 키를 사용한다. 소유자 초대·이관 승인값, 카카오·네이버·TOSS 키를 상시 주입하지 않는다.
5. `server/activation.mjs`의 전용 초대 심사 자료는 현재 비어 있다. 인증·격리·직접 가입 차단·검증 도메인·발송 및 수신·약관·저장소 근거가 준비된 뒤 별도 코드 리뷰를 받는다. 기존 소유자 승인값은 유지한다. 발송 및 저장소 승인이 끝난 버전에서만 그룹의 `AUTH_SEND_ENABLED`와 `EVIDENCE_STORAGE_APPROVED`를 켠다. 공개 가입, 일반 거래 메일, 소셜, 검색 노출, 결제는 계속 끈다. 무료 모집에 TEST 상점은 필요 없다.
6. 승인한 40자리 커밋을 `STAMPY_RELEASE_SHA`에 지정한다. 두 서비스의 빌드 단계에 전달된 `RENDER_GIT_COMMIT`, 실행 시 제공되는 커밋과 이 값이 모두 같아야 한다. 빌드 인수 전달이 누락되면 중단하고 공급자 설정부터 확인한다. 오프라인 `npm run check:deployment`가 `CONFIGURED_ONLY`여야 다음 단계로 진행한다. 이 결과는 DB·인증·전송 성공을 의미하지 않는다.

## 수동 전환과 관찰

1. 신규 초대를 보류하고 기존 서비스 변경이면 가입·모집·신청을 일시 중지한다. 두 서비스에서 승인 커밋을 수동 선택한다. Render 배포 직전 명령 `node scripts/kr9-deploy.mjs verify-web` 및 `verify-worker`가 대상·버전, 읽기 전용 DB 바인딩·RLS·이관 체크섬, Supabase Auth 설정과 비공개 버킷 메타데이터를 확인한다. 실제 메일 발송·파일 쓰기·DB 이관은 수행하지 않는다. 각 결과가 `CHECKED_ONLY`인지 확인한다. 자동 이관이나 승인 검사를 우회하는 명령을 추가하지 않는다.
2. 웹의 Docker 시작 명령 재정의와 작업자 시작 명령은 각각 `node scripts/kr9-deploy.mjs web`, `node scripts/kr9-deploy.mjs worker`다. Render에서 두 명령이 실제로 반영되었는지 확인한다. 웹 `/api/v1/health` HTTP 200, `data.status=ok`, `data.mode=staging`, `data.database=1`을 확인한다. 내부에서는 `node scripts/health.mjs`로 검사한다.
3. 작업자 셸에서 `node scripts/pdf-check.mjs`와 `node scripts/kr9-deploy.mjs monitor`를 실행한다. 후자는 DB 시계 기준 최근 120초 이내의 `worker_pulse`만 통과시킨다. 두 번 이상 시간 간격을 두고 갱신, 작업자 로그, 관리자 화면의 지연·실패·오류 건수도 대조한다. Docker HEALTHCHECK만으로 Render가 자동 복구한다고 가정하지 않는다. 별도 모니터링 연결 전에는 직접 확인한다.
4. [출시 절차](LAUNCH_RUNBOOK.md)에 따라 승인된 관리자 MFA, 정책, 초대 권한을 점검한다. 외부 진단 승인 뒤 웹 셸에서 `npm run check:beta -- --database --https`로 추가 확인한다. 중지 상태에서는 차단 결과가 정상이다. 실제 수신, 파일 접근, 실기기, 작업자 중단, 재시작 뒤 데이터 보존은 별도 증적이 필요하다. 재개 승인 뒤 중지를 단계적으로 해제하고 재점검을 통과한 뒤에만 참가자를 받는다.

## 실패 시 중단·복구

- 배포 직전 검사 실패 시 기존 정상 버전을 유지한다. 오류 코드와 커밋, 시각, 이관 번호만 기록한다. 버전·대상 오류는 두 서비스의 브랜치, 이미지, 환경 그룹, DB 역할과 이관 이력을 대조한다. 승인값이나 이력 행을 변경해 오류를 숨기지 않는다.
- 일부 서비스만 교체되면 점검 모드로 전환하고 발송·예약 등 진행 중인 작업 결과를 확인한 뒤 새 작업자를 중지한다. 현재 DB와 호환되는 직전 승인 커밋이 있다면 두 서비스의 승인 SHA를 함께 되돌려 수동 재배포한다. 이관 버전이 맞지 않으면 구버전을 강행하지 않고 현재 DB에 맞는 수정 빌드를 검증한다.
- DB 장애 시 연결・TLS・한도・권한부터 복구한다. 일시 장애 후 작업자 재연결과 2분 이내 신호 갱신을 확인한다. 계속 중단되면 동일 커밋의 작업자 한 개만 재시작한다. 발송 결과가 불명확한 건은 공급자 기록과 대조하고 예약·종료·스탬프·스티커 처리 내역을 확인한 뒤 미처리 건만 재개한다.
- 이관 중단 시 마지막 커밋된 이력과 SQL 체크섬을 확인한다. 원본을 보존하고 별도 격리 DB에서 같은 버전으로 재연습한다. 복구가 필요하면 암호화된 백업을 별도 DB에 복원하고 Auth 연결, 증빙 객체·키, 계정·권한·신청·주문·원장 정합성과 백업 후 변경분을 대조한다. DB 백업만으로 Auth와 객체가 함께 복원됐다고 판단하지 않는다. 복원 연습 DB에서는 작업자·외부 발송을 금지한다.
- 실제 전환은 복구 대상 재승인, 세션·초대 링크 유효성 검토, 두 서비스 대상 일치, 상태·작업자·권한·중복 처리 검사 뒤 진행한다. 복구 시작·종료 시각, 영향 범위와 손실 가능 구간을 남기고 담당자가 승인할 때까지 점검 상태를 유지한다.
