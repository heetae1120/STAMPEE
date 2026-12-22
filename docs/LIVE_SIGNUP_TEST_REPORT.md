# Phase 14 가입·계정 검증

**LOCAL PASS**는 이 작업 공간의 실제 Node.js 24.22.3, PostgreSQL 17, GoTrue v2.177.0 및 Chromium 156 환경에서 확인한 결과다. 메일은 로컬 전용 파일 수신함을 사용했다. 공급자 응답을 주입하거나 자체 서명한 경우 별도 기재했다.

|환경|판정|근거|
|---|---|---|
|Local|LOCAL PASS|자동 검증 153건 통과, 최종 실패 0건, 건너뜀 0건. 아래 03, 24의 외부 검증은 이 합계에 들어가지 않는다|
|Staging|BLOCKED|전용 관리형 프로젝트, 도메인·수신 승인, 네트워크, HTTPS 호스트와 배포 승인 미확보|
|Production|NOT RUN|운영 계정·정책·수신자·배포와 공개 가입 승인이 없다|

실제 Resend 수신과 외부 장애는 로컬 테스트로 판정하지 않았다. 24개 시나리오 전체에 공통으로 스테이징 검증은 BLOCKED, 운영 검증은 NOT RUN이다. STAGING PASS, PRODUCTION PASS로 기록할 결과는 없다.

## 시나리오

|번호|시나리오|판정|실행한 검증과 남은 범위|
|---|---|---|---|
|01|브랜드 신규 가입|LOCAL PASS|모바일에서 유형 선택, 약관, 로컬 메일, 담당자·조직 등록, 미인증 센터 진입|
|02|체험단 신규 가입|LOCAL PASS|닉네임·지역·관심사·세 채널 등록. 소셜 인증 내역 없음, 신청·원장·스티커 빈 배열 및 잔액 0|
|03|실제 이메일 인증|BLOCKED|로컬 링크와 GoTrue 확인은 성공. 실제 외부 주소로 보낸 메일과 관리형 인증은 미검증|
|04|재발송|LOCAL PASS|1분 이내 동일 요청 억제, 1분 이후 대체 링크, 발급 한도와 기존 링크 폐기. 외부 발송 제외|
|05|만료 링크|LOCAL PASS|DB 만료 후 실패, 화면에서 새 링크 요청, 재사용 차단|
|06|중복 가입|LOCAL PASS|동시 요청 한 건 200, 한 건 409. 실패한 입력의 불필요한 공급자 예약 제거|
|07|잘못된 비밀번호|LOCAL PASS|인증과 로그인에서 거절, 올바른 자격으로 재시도|
|08|로그인·로그아웃|LOCAL PASS|단일·전체 및 세션별 종료, 본인 비밀번호·이메일 변경과 재인증|
|09|브라우저 종료 후 유지|LOCAL PASS|완전 종료한 Chromium과 새 프로세스가 같은 임시 프로필로 복귀. 쿠키 복사 없이 재개, 전체 로그아웃 후 재접속 차단|
|10|비밀번호 찾기·재설정|LOCAL PASS|기존 링크 만료·재사용, 세션 회수, 미인증 계정은 암호 재설정 후 새 이메일 인증까지 차단|
|11|유형별 이동|LOCAL PASS|브랜드 센터·마이페이지·관리자 콘솔, 잘못된 유형과 외부 next 주소 거부|
|12|브랜드 간 격리|LOCAL PASS|요청에 다른 조직 ID를 넣어도 자기 조직에만 저장. 다른 소유자와 초대 팀원에게 비공개 연락처 차단|
|13|체험단 간 격리|LOCAL PASS|타인의 신청 상세 404, 본인 프로필·활동 범위 확인|
|14|일반 회원 관리자 접근 차단|LOCAL PASS|브랜드·체험단 403, 미로그인 API 401, 비최고 관리자와 MFA 미완료 계정 거부|
|15|최고 관리자 MFA|LOCAL PASS|초대, 최초 비밀번호, TOTP 등록, 코드 오류·재사용·만료, 54개 권한 대조|
|16|가입 회원 전체 조회|LOCAL PASS|이메일 인증 전 회원 포함, 부분 마스킹, 최근 MFA와 감사 확인|
|17|유형 필터|LOCAL PASS|Chromium에서 전체·브랜드·체험단 전환과 목록 확인|
|18|인증 전 공개 차단|LOCAL PASS|조직 초안 저장 가능. 공개로 이어지는 제출과 구매는 서버에서 거부|
|19|정지·복구|LOCAL PASS|관리 화면에서 정지·해제. 정지 중 로그인 금지, 해제 후 과거 세션 무효 및 새 로그인 성공|
|20|탈퇴|LOCAL PASS|미해결 활동·소유 조직이 있는 경우 검토 대기. 일반 탈퇴와 세션 회수, 탈퇴 계정 정지 해제 거부|
|21|서버 재시작|LOCAL PASS|서로 다른 Node 프로세스가 같은 PostgreSQL에서 프로필과 유효 세션 복구. 별도 백업 복원 시험 포함|
|22|모바일 가입·로그인|LOCAL PASS|320px 가입·오류·재요청 및 375px 양 유형 가입·로그인, 계정·관리자 동작. 물리 단말은 미실행|
|23|가입 중단|LOCAL PASS|관리자 설정 변경 후 상태에서 가입 비활성, 직접 POST 503. 승인 없는 호스팅 플래그 거부|
|24|외부 서비스 장애 복구|BLOCKED|격리 시험에서는 응답 유실, 잘못된 설정, 타임아웃 후 복구, 발송 실패·미상과 서명 검증을 확인했다. 실제 공급자 장애 및 복구는 미실행|

## 실행 명령과 최종 집계

빌드한 산출물로 실행했다. 인증 테스트는 파일에 생성된 로컬 키를 읽고, 일반 PG 시험은 별도 `stampy_test` DSN을 사용한다. 운영·관리형 환경에서 이 명령을 실행하지 않는다. 테스트 수는 Node 실행기 기준이며 겹치는 회귀와 재시작의 하위 시험을 포함한다. 수정 전 실패와 재실행을 합산하지 않았다.

|실행|통과|
|---|---:|
|`npm run test:infra`|6|
|아래 기본 회귀 묶음|36|
|아래 브라우저 회귀 묶음|7|
|`npm run test:pg`|18|
|`npm run test:hosted`|1|
|`npm run test:auth`|30|
|`npm run test:live-auth`|14|
|`npm run test:release-readiness`|13|
|`npm run test:production-readiness`|12|
|`npm run test:rc`|14|
|`npm run test:rc-pdf`|2|
|**합계**|**153**|

```bash
export STAMPY_CHROME=/usr/bin/chromium
npm run typecheck
npm run build:production
npm run build:phase02
npm run check:public
node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,phase12-5}.test.mjs
node --test --test-concurrency=1 tests/{atlas,admin,business,reviewer,analytics,phase08}-browser.test.mjs
```

- 별도 Compose 프로젝트 `stampy14`와 `stampy14test`에서 캐시된 이미지를 사용했다. 실제 PG에 `npm run db:migrate`, `npm run worker -- --once`, `npm run diagnose`, `npm run backup:drill`을 실행했다. 일반 시험 DB 복원은 이관 31개, 테이블 107개, 감사 19건과 원장·재고를 대조했다. 관리형 사용자 데이터 복원은 미실행이다.
- `docker build`의 `web`, `worker-paged` 대상 모두 성공했다. Render 예시 파일은 로컬 YAML 파싱과 기본 플랜·자동 배포 중지 값만 확인했다.
- `node --env-file=.stampy-local/auth.env scripts/preview-auth.mjs --owner`로 로컬 전용 서버를 실행했다. `node --env-file=.stampy-local/auth.env scripts/live-auth-check.mjs`는 DB 검사 완료, 직접 가입 차단, 발송 NOT RUN, 가입 LOCAL ONLY, 세 승인과 정책 false를 반환했다.
- [신규 브라우저 시험](../tests/live-browser.test.mjs)은 유형 선택, 두 가입 폼, 인증, 로그인, 계정의 가로 넘침을 확인했다. [기존 브라우저 회귀](../tests/release-browser.test.mjs)도 64개 화면에서 320·375·390·430·768·1024·1440·1920px를 검사했고 넘침은 없었다. 모든 폭에서 모든 시나리오를 반복한 것은 아니다.
- [신규 서버 시험](../tests/live-auth.test.mjs)은 로컬 제한 DB 역할로 회원 생성·인증과 RLS 검사를 수행했다. 로컬 GoTrue 직접 가입은 422 `signup_disabled`로 거부됐다. 관리형 응답은 확보하지 못했다.

## 발견 후 수정한 문제

- 기존 승인 문구 변경으로 사업자 브라우저 검사가 실패해 수동 인증 승인 상태를 다시 명시했다.
- GoTrue가 직접 가입을 차단할 때 반환하는 실제 API 버전별 오류를 확인하고 HTTP 상태와 오류 코드를 함께 검사했다.
- Chromium 프로필을 재사용할 때 남은 디버깅 포트를 읽거나 브라우저가 저장을 마치기 전에 종료하는 문제가 있었다. 시험 프로필의 포트 표시 파일만 정리하고 종료 완료를 기다리도록 고쳤다.
- Svix 버전에서 서명 검증 성공 시 반환값이 비어 있었다. 검증 이후 원본 본문을 파싱하도록 수정하고 중복, 위조, 시간 초과, 발송 결과 기록 전 수신을 재검증했다.
