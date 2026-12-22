# STAMPY 국내 상용화 5단계 · 출시 준비

**로컬 검증 통과 · 외부 베타와 상용 출시 보류**

[최신 5단계 재검증](KR_STAGE_5_RECHECK.md)에서 제어 경로, 동시 가입과 복원 격리 결과를 확인한다. 아래 실습은 재검증 브랜치 기준이며 검증 수치는 최초 5단계 기록이다.

원격 `feature/kr-stage-4-rewards`와 로컬 기준 커밋 `bf575ec0babc8766c2efde663f6cb079594acb99`가 일치함을 확인하고 `feature/kr-stage-5-launch-readiness`에서 작업했다. [국내 출시 로드맵](LAUNCH_ROADMAP.md)에 따라 기존 관리자 콘솔, 인증 서버, 운영 설정, PostgreSQL과 작업자를 보완했다. 신규 테이블이나 데이터 이전은 없다. 기존 회원과 원장, 정적 데모와 3600번 회원 서버, 환경별 활성화 승인 기록은 유지했다.

## 직접 확인하기

Node.js 24와 Docker Compose v2를 설치한 개인 PC에서 Docker를 켠다. 새 폴더에서 다음 명령을 사용한다. 기존 실습을 이어갈 때는 같은 작업 폴더와 DB 볼륨을 유지한다.

```sh
git clone --branch feature/kr-stage-5-launch-readiness-recheck --single-branch https://github.com/heetae1120/STAMPY.git STAMPY-launch
cd STAMPY-launch
npm ci
npm run journey:preview -- --owner --beta
```

1. [최초 관리자 등록](JOURNEY_PREVIEW.md) 2절에 따라 개인용 `.stampy-local/journey/start.html`에서 비밀번호와 인증 앱을 등록한다. 기존 관리자는 [관리자 로그인](http://127.0.0.1:3500/admin-login)을 이용한다. 이 파일에는 인증 링크가 들어 있으므로 공유하지 않는다.
2. [시스템·연동 상태](http://127.0.0.1:3500/admin/operations)에서 **출시 준비 점검**을 확인한다. **제한 가입 실습**에서 `studio@stampy.test`는 브랜드, `paper@stampy.test`는 체험단으로 허용한다. 이미 가입한 주소는 다른 가상 주소로 바꾼다.
3. 서로 다른 브라우저 프로필에서 [가입하기](http://127.0.0.1:3500/signup)를 열고 허용한 주소와 유형으로 신청한다. 개인용 파일 수신함에서 각 계정의 인증을 마치고 [브랜드 센터](http://127.0.0.1:3500/business)와 [마이페이지](http://127.0.0.1:3500/my)를 확인한다. [제한 가입 상세 안내](BETA_OPERATION_PLAN.md)
4. 실습을 마친 뒤 최고 관리자가 **신규 접수 관리**에서 중지 훈련을 선택한다. 새 가입과 교환은 멈추고 기존 계정은 로그인할 수 있다. 설정은 재시작해도 남는다. [중지 전 상태와 감사 기록을 확인](LAUNCH_RUNBOOK.md)하고 [운영 설정](http://127.0.0.1:3500/admin/settings)에서 필요한 항목만 재개한다.
5. 두 번째 터미널에서 `npm run journey:stop`으로 종료한다. 주소는 실행한 PC에서만 열린다. 다시 제한 가입으로 실행하려면 `--beta`를 매번 붙인다. 생략하면 일반 로컬 가입 모드다. 이 실습은 이미 가입한 회원의 접근을 제한하지 않는다.

## 수정 사항과 동작 범위

| 영역 | 변경 내용 |
|---|---|
| 시작 검사 | 현재 코드가 모르는 DB 이관 기록을 허용하던 문제를 고쳤다. 전체 이관 검사에서 누락·체크섬·DB 환경과 함께 확인한다. |
| 운영 상태 | [관리자 화면](../app/admin/Launch.tsx)과 [상태 조회](../server/launch.mjs)에 작업자 수신 없음·정상·2분 이상 지연·미래 시각을 구분했다. 10분 넘게 밀린 작업은 유효한 점유가 있는 동안 제외한다. 실패·확인 필요 메일과 작업 건수를 표시하고 내부 오류 원문은 제외했다. |
| 승인 | 활성 최고 관리자 인증 앱 등록 여부, 세 가지 현재 가입 정책의 효력·승인, 운영 의사결정 20건과 환경별 활성화 여부를 구분했다. 운영 총괄은 조회할 수 있고 일반 회원에게는 접근을 거부한다. |
| 중지 | 설정이 잘못되거나 없을 때 가입 등이 열리는 문제와 상태 조회·중지 직전 예약 공고가 먼저 공개될 수 있는 문제를 수정했다. 최근 MFA와 권한을 확인한 최고 관리자가 일곱 설정을 한 번에 변경한다. 버전이 바뀌면 전부 취소하며 동일한 중지를 반복해도 이력이 늘지 않는다. 진행 중인 외부 요청은 회수할 수 없다. |
| 제한 가입 | [실습 전용 허용 기록](../server/local-beta.mjs)에 주소의 키 기반 식별값과 유형을 저장한다. 24시간 이내 한 번 유효하고 철회 가능하다. 동시 가입은 한 건만 저장되며 약관 검증 실패 시 허용이 복구된다. 실습에 소셜 로그인과 모의 카드 옵션을 함께 쓸 수 없다. |
| 복원 | [복원 훈련](FINAL_RECOVERY_DRILL.md)에서 임의 이름의 별도 시험 DB만 변경한다. 기존 세션과 인증 링크, 복사된 작업자 실행 기록을 제거한다. 대기·발송 중인 메일과 전환 전송을 격리하고 작업자 기동을 차단한다. |

## 검증 근거

- [서버 검사 9건](../tests/kr-launch.test.mjs)에서 잘못된 설정, 이관 불일치, 권한과 MFA, 버전 충돌, 예약 공개 시점, 허용 만료와 동시 가입, 잘못 지정한 복원 대상 거절을 확인했다. 신규 접수 중지 후 기존 주문 조회·복구와 모의 환불을 확인했다.
- [Chromium 검사 1건](../tests/kr-launch-browser.test.mjs)에서 최고 관리자·브랜드·체험단·방문자 네 프로필로 허용·철회·가입·파일 수신함 인증·중지·재로그인을 확인했다. 허용 전·철회 후·유형 불일치와 회원의 관리자 접근을 거부했다. 관리자 점검·가입 허용·긴급 중지 화면에서 320, 375, 390, 430, 768, 1024, 1440, 1920px를 검사했다. 종료 시 활성 계정 3개, 결제 0건이었다.
- [캠페인 검사](../tests/journey-browser.test.mjs)에서 여섯 브라우저로 기존 역할별 흐름과 앱·작업자·DB·GoTrue 재기동 후 기록을 확인했다. [복원 검사](../tests/release-e2e.test.mjs)는 별도 PostgreSQL DB로 복원한 뒤 로컬 GoTrue와 Chromium으로 다시 로그인하고 본인 쿠폰을 확인했다. 원본 상태를 보존하면서 거래·인증 메일 4건과 전환 1건을 격리했다. 복원본 거래 메일 발송 호출은 0건이었다.
- [로컬 부하 검사](../tests/release-load.test.mjs)에서 주문·모의 승인·교환·환불 반복과 페이지별 최대 50개 동시 요청을 검사했다. Chromium과 [비특권 PDF 작업자](../tests/rc-pdf.test.mjs)에서 한글 11쪽 문서 두 개씩을 병렬 생성했다. 작업자 종료·실패·재시작 후 보고서 한 건만 완료되고 승인된 PDF와 CSV를 조회했다. 대상 호스트의 성능과 복구 시간은 별도 검증이 필요하다.

## 실행 명령과 결과

Linux, Node.js 24, npm 11, Docker Compose v2, PostgreSQL 17, 로컬 GoTrue와 Chromium을 사용했다. 기존 로컬 인증 환경을 사용했고 각 시험은 별도 스키마 또는 일회용 DB를 만들었다. 새 개발 환경에서는 `npm ci` 후 `npm run auth:up`으로 로컬 시험 DB와 인증 서버를 먼저 준비한다. 외부 인증 환경변수를 로드하지 않은 셸에서 실행한다.

```sh
export STAMPY_CHROME=/usr/bin/chromium
npm run check:launch
STAMPY_TEST_PG=1 node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/kr-launch.test.mjs tests/seo.test.mjs tests/postgres.test.mjs tests/hosted-browser.test.mjs
node --test tests/hosted-connection.test.mjs
```

`check:launch`는 TypeScript 타입 검사, 운영용 빌드, 공개 파일 검사, `test:launch`, `test:release-security`, `test:commercial-e2e`를 실행한다. `npm run build:phase02`와 `npm run diagnose`도 로컬에서 실행했다. 빌드 산출물과 테스트 설정·덤프는 커밋하지 않았다.

| 최종 실행 명령 | 성공 |
|---|---|
| `npm run check:launch` | 9 + 1 + 5 + 2 |
| 위 PostgreSQL 추가 검사, 로컬 TLS 설정·오류 분류 검사 | 18 + 2 |
| `npm run test:release-load`, `npm run test:release-pdf`, `STAMPY_PAGED_IMAGE=stampy:kr5-paged-5acb564 npm run test:rc-pdf` | 1 + 1 + 2 |
| `npm run test:rewards`, `npm run test:payments`, `npm run test:campaigns`, `npm run test:members`, `npm run test:journey-rules` | 11 + 10 + 3 + 5 + 8 |
| `npm test`, `npm run test:infra`, `npm run test:auth`, `npm run test:live-auth` | 9 + 6 + 49 + 14 |
| `npm run test:phase02`, `npm run test:phase03`, `npm run test:phase04`, `npm run test:phase06` | 1 + 1 + 2 + 8 |
| `npm run test:phase07`, `npm run test:phase07-perf`, `npm run test:phase08` | 11 + 1 + 1 |
| `npm run test:reviewer-browser`, `npm run test:business-browser`, `npm run test:admin-browser`, `npm run test:analytics-browser`, `npm run test:phase08-browser` | 각 1 |
| `npm run test:phase16-17`, `npm run test:phase12-5`, `npm run test:rc` | 32 + 5 + 14 |
| `npm run test:production-readiness`, `npm run test:payment-contract`, `npm run test:marketing` | 12 + 7 + 2 |

PDF 작업자 시험은 기존 로컬 `stampy:14-paged` 런타임에 구현 커밋 `5acb564`의 서버, 앱, PDF 점검 스크립트와 폰트를 복사한 별도 이미지로 실행했다. 재실행 시 동일 소스의 `worker-paged` 이미지 이름을 `STAMPY_PAGED_IMAGE`에 지정한다. 이미지와 시험 파일은 외부로 전송하지 않았다.

초기 결함 재현 후 코드를 수정했다. 브라우저 검사에 별도 인증 DB 환경이 섞여 기동이 차단된 문제는 실행 프로세스를 분리했다. PostgreSQL 추가 검사 첫 실행에서 DB 선택 옵션 누락으로 실패한 2건은 `STAMPY_TEST_PG=1`을 지정해 전체 18건을 다시 확인했다. 보안 검사나 예상 결과는 완화하지 않았다.

최종 실행 합계 258건 중 출시 점검 9건, 결제 계약 7건, 출시 브라우저 1건을 중복으로 제외했다. **테스트 이름 기준 241건 성공, 실패·건너뜀·취소·TODO 각 0건**이다. 초기 재현과 별도 반복 실행은 합계에 넣지 않았다.

## 공개 전 남은 조건

**외부 스테이징·운영 검증은 NOT RUN**이다. [차단 대장](FINAL_BLOCKER_REGISTER.md)과 [운영 전환 절차](PRODUCTION_ACTIVATION_GUIDE.md)를 유지한다.

- 사업자·약관·개인정보·마케팅 정책, 대상 환경과 비상 관리자 복구 절차의 승인
- 관리형 DB·인증·저장소 격리와 복원, 외부 경보·장애 대응, 실제 호스트에서 PDF 격리와 용량 검증
- 실기기·다른 브라우저 엔진, 실제 인증 메일 도착·반송, 보상 공급·재고·고객 대응 검증
- 유료 모집 전 PG 계약과 시험 상점 왕복, 정산·환불 정책 및 별도 활성화 승인

외부 서비스를 연결하거나 실제 메일·쿠폰·결제·환불을 실행하지 않았다. 공개 가입, 유료 가입, 운영 배포와 main 병합을 진행하지 않았다.
