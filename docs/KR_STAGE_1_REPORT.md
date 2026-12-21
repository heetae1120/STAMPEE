# 국내 상용화 1단계 회원 서버 재검증

**판정은 LOCAL PASS다.** 기존 1단계 커밋 `28489f8`을 포함한 6·7단계 작업본 `e50ba7c`에서 확인했다. [실행 방법](../README.md#국내-상용화-1단계--이메일-회원-서버) · [서비스 설계](SERVICE_DESIGN.md) · [로드맵](LAUNCH_ROADMAP.md) · [다음 단계 요청문](CODEX_NEXT_TASK.md)

## 실행과 확인

1. Node.js 24와 Docker Compose v2를 준비한다. 외부 서비스 환경변수가 없는 셸에서 처음에는 `npm ci`, 이후에는 `npm run members:start`를 실행한다. 앱은 127.0.0.1의 3600번, PostgreSQL은 55445번, GoTrue는 59987번을 사용한다.
2. 같은 컴퓨터의 첫 브라우저에서 [회원가입](http://127.0.0.1:3600/signup)을 열고 체험단 또는 브랜드로 가입한다. 가상 주소와 시험용 비밀번호만 사용한다. 개인 PC의 `.stampy-local/members/start.html` 파일을 열어 새로고침하고 인증 링크에서 확인한다. 수신함에는 다른 시험 계정 링크도 있으므로 공유하지 않는다.
3. [로그인](http://127.0.0.1:3600/login) 후 체험단은 [프로필](http://127.0.0.1:3600/my/profile), 브랜드는 [계정 설정](http://127.0.0.1:3600/account)의 브랜드 정보를 수정한다. 다른 브라우저 프로필에서 같은 계정으로 로그인해 저장한 값을 비교한다. 두 번째 회원의 화면에서도 정보가 분리되는지 확인한다.
4. 별도 터미널에서 `npm run members:stop` 후 `npm run members:start`로 재기동한다. 기존 폴더의 비밀키와 Docker 볼륨을 함께 유지한다. `npm run serve`로 확인하는 Pages 데모는 회원 DB와 별도다.

## 구현과 보완

- 기존 React 화면, Node.js API, 34개 이관과 영구 PostgreSQL 볼륨, GoTrue 이메일 인증과 bcrypt 검증을 재사용했다. 기존 이관 SQL, 웹 디자인, Pages 배포 파일은 그대로 유지했다. 데모 값은 회원 데이터로 복사하지 않는다.
- 로그인 세션 식별자는 HttpOnly·SameSite=Lax 쿠키로 전달하고 DB에는 다이제스트를 저장한다. HTTPS 환경에서는 Secure도 적용한다. 변경 요청은 동일 출처와 CSRF 방어 헤더를 확인한다. 회원별 응답은 `no-store`다. [세션 정책](SESSION_SECURITY.md)
- 종료된 프로세스의 실행 기록 때문에 3600번 서버가 시작하지 못하는 현상을 재현했다. 시작할 때 앱 포트를 먼저 확보하고, 종료 사실을 확인한 프로세스의 기록만 교체한다. 유효한 실행 기록이나 판독할 수 없는 값은 보존한다. 이미 작동하는 DB와 인증 컨테이너는 저장된 프로젝트와 정확한 포트가 맞을 때만 재사용한다.
- 초대 모드 전환 전의 세션으로 본인 계정 API가 계속 응답하는 경우를 재현했다. 계정 조회·설정에도 초대 검사를 적용하고 미승인 세션은 상태 확인 시 종료한다. 일반 회원 서버는 독립적으로 가입할 수 있다.
- 별도 Chromium 프로세스에서 두 체험단 계정과 두 브랜드 조직을 각각 검사했다. PC와 모바일 크기 사이의 프로필 읽기·수정, 버전 충돌, 다른 회원 접근 거절, 다른 조직의 수정 버전 재사용 거절, 로그아웃·전체 로그아웃·만료·재로그인을 확인했다. 앱·작업자·DB·인증 서버 재기동 후에도 두 유형 모두 저장값이 유지됐다.
- 비로그인 프로필은 401, 타 회원 지정과 CSRF 누락은 403, 잘못된 JSON은 400, 오래된 수정 버전은 409였다. 브랜드 계정 조회에 다른 조직 번호를 넣어도 세션 소속 정보만 응답했다. 비공개 수신함 파일의 HTTP 요청은 404였다.

## 실행 결과

Node.js 24.22.3, PostgreSQL 17, 로컬 GoTrue, Chromium 156을 사용했다. `npm run auth:up -- --no-recreate --wait`로 별도 인증 시험 환경을 준비했다. `npm run typecheck`, `npm run build:phase02`, `npm run build:production`, `npm run check:public`을 통과했다. 브라우저 실행 경로는 `STAMPY_CHROME=/usr/bin/chromium`이었다.

| 명령 | 통과 |
|---|---:|
| `npm run test:members` | 6 |
| `npm run test:auth`, `npm run test:live-auth` | 49 + 14 |
| `npm run test:infra`, `npm run test:release-security` | 6 + 5 |
| `npm run test:beta`, `npm run test:cutover` | 5 + 2 |
| `npm test`, `npm run test:phase04`, `npm run test:phase08` | 9 + 2 + 1 |
| `npm run test:reviewer-browser`, `npm run test:business-browser`, `npm run test:phase08-browser` | 1 + 1 + 1 |
| `node --test tests/journey-safety.test.mjs` | 2 |
| **최종 합계** | **104** |

실패·건너뜀·취소 각 0건이다. 마지막 완료 결과만 합산했다. 회원 브라우저 검사의 문서 전환 시점과 추가 검사식 오류를 수정하고 전체 회원 검사를 다시 실행했다. 추가 초대 시험에서 Docker 인증 컨테이너 기동이 두 차례 실패했다. 원인은 확정하지 못했다. 오류 유형을 구분하도록 진단을 보완하고 단독 브라우저 및 전체 초대 검사를 다시 실행했다.

브라우저는 별도 프로필의 Chromium이며 화면 너비 320·360·375·390·412·430·768·1024·1440·1920px를 체험단 프로필에서 검사했다. 실기기, 다른 엔진, 실제 수신 메일, 운영 HTTPS와 외부 DB는 미검증이다. 외부 서비스 활성화와 운영 배포를 진행하지 않았다.
