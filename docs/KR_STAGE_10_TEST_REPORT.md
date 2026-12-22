# 국내 10단계 · 테스트 결과

**LOCAL PASS · 197건 통과, 실패 0건, 취소 0건, 건너뜀 0건.** 아래 로컬 명령의 최종 Node 테스트 집계를 합산했다. 재시도와 반복 검사는 중복 가산하지 않았다. 빌드와 수동 확인은 별도다. 외부 환경은 이 집계에 포함하지 않는다.

## 재현 조건과 명령

Node.js 24, Docker Compose v2, 격리한 PostgreSQL 17·GoTrue, Chromium을 사용했다. OAuth는 127.0.0.1의 모의 서버와 실제 브라우저 리다이렉트를 사용한다. 이메일은 로컬 수신함, 사업자 자료는 합성 파일, 보상은 테스트 DB 안의 기록이다. 실제 사용자, 외부 인증, 메일 및 결제망은 사용하지 않는다.

`npm ci`, `npm run auth:up`, `npm run build:production`, `npm run build:phase02`를 준비한다. 여기서는 `STAMPY_CHROME=/usr/bin/chromium`으로 실행했다. 테스트는 각자 별도 시험 스키마 또는 DB를 사용한다. 같은 전용 포트를 사용하는 명령은 순서대로 실행한다.

| 실행 명령 | 통과 | 확인 범위 |
|---|---:|---|
| `npm run test:stage10` | 24 | 두 공급자 가입, 거절·만료·코드 재사용, 동일 이메일, 동시 요청, 재인증·해제·탈퇴, MFA와 승인 경계, 모바일·PC |
| `npm run test:social-free` | 1 | A~E를 6개 브라우저 세션으로 연속 검증 |
| `npm run test:auth` | 49 | 기존 이메일·소셜, 관리자, 소유자 카카오 진단·가입·비공개 공고, 사업자·결제 권한 |
| `npm run test:live-auth` | 14 | 이름의 live는 기존 스크립트명이며 실제 발송과 무관. 세션 복구·회수와 메일 처리 |
| `npm run test:members` | 6 | 독립 브라우저, 동시 편집, 재기동, Pages 데모 분리 |
| `npm run test:free` | 5 | 기존 8.5단계 무료 경로 |
| `node --test --test-name-pattern="KR 2" tests/journey-browser.test.mjs` | 1 | 기존 쿠폰 경로, 역할과 보상 |
| `npm run test:beta` | 8 | 초대 전용 가입, 역할·재시작 |
| `npm run test:launch` | 16 | 접수 중단, 운영 점검과 장애 대응 |
| `npm run test:stage9` | 17 | 이관 중단·재시도·복원, RLS, 증빙·작업자, 초대·장애 |
| `npm run test:beta-safety` | 13 | 초대 환경 격리·사전 점검 |
| `npm run test:cutover` | 4 | 033·034에서 038, 이력과 별도 복원 |
| `npm run test:activation-security` | 8 | 활성화·외부 장애·접근 제어 |
| `node --env-file=.stampy-local/auth.env --test tests/staging-access.test.mjs tests/staging-admin.test.mjs` | 9 | 설정과 모의 응답으로 시험 환경 승인 경계 확인 |
| `npm run test:infra` | 6 | 환경과 공급자, 게이트웨이 |
| `npm run test:release-security` | 5 | 공개 차단과 보안 회귀 |
| `node --test tests/journey-safety.test.mjs` | 2 | 로컬 범위와 모집 시계 |
| `npm run test:commercial-e2e` | 2 | 역할별 64화면 및 통합 흐름 |
| `APP_ENV=test STAMPY_TEST_PG=1 node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/postgres.test.mjs tests/hosted-browser.test.mjs` | 7 | PostgreSQL, 호스팅 모드 로컬 브라우저 |
| **합계** | **197** | **실패·취소·건너뜀 0** |

`npm run typecheck`, `npm run build:production`, `npm run build:phase02`, `npm run check:public`, `git diff --check`를 통과했다. `npm run social:preview`로 실행해 3900 포트에서 가입·로그인·역할별 화면 경로 6개의 HTTP 200과 모의 공급자 2개, 무료 모드 상태를 확인하고 `npm run social:stop`으로 종료했다. 권한은 HTTP 셸 응답과 별개로 E2E와 API에서 확인했다.

## A~E 재검증

| 시나리오 | 실제 확인한 내용 | 판정 |
|---|---|---|
| A | 모의 카카오 브랜드 → 담당자·브랜드 등록 → 인증 전 공개 거부 → 합성 증빙 심사 → 무료 공고 검토·수정·승인 → 소유자 게시·모집 시작 | LOCAL PASS |
| B | 모의 네이버 체험단 → 프로필 → 모집 목록과 상세 → 신청 → 후보 검토·선정 → 체험 완료 → 리뷰 제출·보완·승인 → 테스트 원장과 스티커 | LOCAL PASS |
| C | 카카오 체험단 재로그인 → 신청·예비 선정 상태, 제외 결과와 알림 조회 | LOCAL PASS |
| D | 네이버 브랜드 별도 등록 → 모집 초안 작성 → 재로그인 후 기존 초안 확인, 타사 접근 거부 | LOCAL PASS |
| E | 최고관리자 TOTP → 가입 경로 필터 → 회원 정지·세션 회수 → 소셜 로그인 거부 → 정지 해제 후 정상 로그인 | LOCAL PASS |

무료 모집에서 견적·주문·구매 권리·거래 이벤트·쿠폰 사용·가격 버전은 각 0건이다. 앱, 작업자, PostgreSQL과 GoTrue를 재시작하고 MFA, 암호화한 프로필, 초안과 완료 상태를 다시 확인했다. 034→035→036→037→038 이관 전후 기존 행을 비교하고 별도 DB에 pg_dump/pg_restore 후 전체 행과 최고관리자 권한 54개를 대조했다.

## 브라우저와 캡처

가입 재개, 카카오·네이버 × 브랜드·체험단 4개 조합의 가입·로그아웃·재로그인은 수정 후 **3회 연속 통과**했다. 추가로 375px에서 취소 후 재시도, 연결 동의, 재인증, 연결 해제, 남은 로그인 수단과 최초 가입 경로 유지를 확인했다. 가입 화면 5종에서 360·375·390·430·768·1440·1920px 가로 넘침과 버튼 위치·높이를 확인했다. 별도 64화면 회귀는 320·375·390·430·768·1024·1440·1920px에서 가로 넘침 0건이다. 실기기 시험은 하지 않았다.

| 화면 | 모바일 | PC |
|---|---|---|
| 로그인 | [390](screenshots/kr10/login-390.webp) | [1440](screenshots/kr10/login-1440.webp) |
| 역할 선택 | [390](screenshots/kr10/roles-390.webp) | [1440](screenshots/kr10/roles-1440.webp) |
| 동의 | [390](screenshots/kr10/consent-390.webp) | [1440](screenshots/kr10/consent-1440.webp) |
| 브랜드 | [390](screenshots/kr10/brand-390.webp) | [1440](screenshots/kr10/brand-1440.webp) |
| 체험단 | [390](screenshots/kr10/reviewer-390.webp) | [1440](screenshots/kr10/reviewer-1440.webp) |

캡처 재현은 `KR10_CAPTURE=1 node --env-file=.stampy-local/auth.env --test tests/kr10-browser.test.mjs`로 한다. 합성 폼만 캡처하며 토큰, 관리자 초대, MFA와 식별 가능한 회원 자료를 발행하지 않는다.

## 실패와 재검증

- 초기 Chromium 기동 제한으로 소유자 관련 4건이 실패했다. 실행 환경을 바로잡고 동일 기준으로 다시 통과했다.
- 공급자 목록이 비었을 때 SQL 비교가 이메일 세션을 함께 지워 재시작 시험이 실패했다. 로그인 제공사 값이 있는 경우로 조건을 제한하고 동일 회원의 이메일 세션 보존과 소셜 세션 회수를 검증했다.
- 모바일 고정 메뉴가 긴 동의 폼과 겹쳤다. 인증 화면에 한해 일반 배치로 바꾸고 검사를 추가했다. 로고 에셋 경로로 인한 빌드 실패는 기존 SVG를 번들에서 해석하도록 수정 후 재빌드했다.
- 두 번째 브랜드가 자체 브랜드를 생성한 뒤 초안을 만들도록 시나리오를 수정했다. 기존 2단계·8.5단계는 원래 초안 수와 검증을 유지했다. 로컬 서버 종료 시 Chromium 유휴 소켓 처리도 보강했다.

**외부 검증 6개 묶음은 집계에서 제외했다.** 공식 OAuth·버튼 원문 대조는 프록시 403으로 BLOCKED다. 실제 카카오 왕복·철회와 네이버 왕복·철회는 각각 BLOCKED다. 전용 관리형 DB·스토리지·메일 복구, 외부 웹·작업자 배포, iOS·Android 실기기는 각각 NOT RUN이다. 시험 서버·운영 PASS는 없다.
