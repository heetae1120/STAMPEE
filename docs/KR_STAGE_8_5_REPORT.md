# 국내 상용화 8.5단계 · 회원 간 무료 모집

기준은 `main`의 `d073d288b2451907d5028949a9dbae8acde35584`, 작업 브랜치는 `feature/kr-stage-8-5-free-recruitment`다. 이 단계의 무료는 브랜드가 플랫폼에 내는 모집 비용을 뜻한다. 브랜드가 제공할 혜택과 참여자의 추가 부담은 공고에 따로 안내한다.

## 내 PC에서 사용하기

Node.js 24 및 Docker Compose v2가 필요하다. 외부 서비스 설정이 없는 터미널을 열고 새 폴더에서 실행한다.

```sh
git clone --branch feature/kr-stage-8-5-free-recruitment https://github.com/heetae1120/STAMPY.git STAMPY-free
cd STAMPY-free
npm ci
npm run free:preview
```

브라우저 프로필을 관리자·브랜드·체험단으로 분리한다. 모든 주소는 서버를 실행한 PC에서만 열린다. 회원은 직접 가입하며 데이터는 이 실습 전용 PostgreSQL에 저장된다. 메일은 `.stampy-local/free/start.html`에서 새로고침해 확인한다. 이 파일에는 유효한 초대와 인증 링크가 있으므로 공유하지 않는다.

1. **최고 관리자**가 수신함의 초대에서 최초 비밀번호를 설정한다. [관리자 로그인](http://127.0.0.1:3800/admin-login)에서 `owner@stampy.test`로 로그인해 인증 앱을 등록한다.
2. **브랜드와 체험단**이 각자 [가입](http://127.0.0.1:3800/signup)에서 역할을 고르고 `studio@stampy.test`와 `reader@stampy.test` 등 서로 다른 가상 주소를 사용한다. 각 프로필에서 자신의 인증 링크를 열어 인증하고 [로그인](http://127.0.0.1:3800/login)한다. 이 실습은 초대 코드 없이 사용할 수 있다.
3. **브랜드**는 [브랜드 센터](http://127.0.0.1:3800/business)의 브랜드 관리에서 표시할 브랜드를 등록한다. [사업자 인증](http://127.0.0.1:3800/business/verification)에 `.stampy-local/free/sample.png`와 합성 자료를 사용한다. 예시로 개인사업자, `0000000015`, 가상 상점, 가상 대표, 가상 주소, `000-0000-0000`을 쓸 수 있다. 신청서 저장 후 동의하고 신청한다.
4. **관리자**는 [사업자 인증](http://127.0.0.1:3800/admin/verification)에서 검토 시작, 증빙 다운로드, 확인 항목과 사유 입력, 승인을 진행한다. **브랜드**는 [내 캠페인](http://127.0.0.1:3800/business/campaigns)에서 콘텐츠형 공고를 작성하고 검토를 요청한다. 방문형은 매장 등록과 매장 검증도 필요하다.
5. **관리자**가 [캠페인 운영](http://127.0.0.1:3800/admin/campaigns)에서 검수 후 승인하면 **브랜드 소유자**가 공고 현황의 **무료 모집 공개 또는 예약**을 누른다. 시작 전이면 예약되고 모집 기간 중이면 즉시 열린다. 별도 상품이나 쿠폰을 만들 필요가 없다.
6. **체험단**은 [모집 목록](http://127.0.0.1:3800/experiences)에서 제목을 찾아 채널·주소와 계획을 입력하고 신청한다. [마이페이지](http://127.0.0.1:3800/my)에서 내역을 확인한다. 마감 후 관리자가 선정 단계로 넘기면 브랜드가 후보를 제출하고 관리자가 최종 선정한다. 이후 체험 완료, 리뷰 제출·검수 및 보상 절차는 기존과 같다.

다른 터미널에서 `npm run free:time`으로 한국 시각을 확인한다. 기다리지 않고 예약을 확인하려면 `npm run free:time -- YYYY-MM-DDTHH:mm`의 자리표시자를 공고의 실제 시작 시각으로 바꿔 입력한다. 미래 365일 범위에서 이 실습의 모든 공고 시계가 바뀐다. `npm run free:time -- live`로 현재 시각으로 돌아가도 진행된 상태는 되돌아가지 않는다. `npm run free:stop`으로 종료하고 같은 폴더에서 `npm run free:preview`로 이어 쓸 수 있다.

## 변경과 보호 범위

- [이관 036](../server/migrations/036_free_recruitment.sql)은 기존 공고의 `free_recruitment`를 거짓으로 두고 `free_review_version`을 비워 둔다. 새 브랜드 공고의 방식을 서버가 정한다. 클라이언트 입력, 수정, 설정 변경으로 기존 공고를 무료로 전환할 수 없다. 복제는 다시 검토가 필요한 새 초안이다.
- [무료 공개 API](../server/free-recruitment.mjs)는 `POST /api/v1/business/campaigns/:id/publish-free`에서 조직 소유권, 승인 상태, 버전, 모집 기한과 일시 중지를 검사한다. 같은 공고를 잠그고 공개 근거와 감사 이력을 한 트랜잭션에 남긴다. 예약 개시와 신청 시 사업자·소유자 상태, 검수본, 브랜드·매장, 채널 허용 및 정책 버전을 재확인한다. 모집 중단 중 기한이 지난 예약은 열지 않는다.
- 결제 작업과 분리한 작업자가 예약 개시와 마감을 처리한다. 주문·결제 중단은 무료 모집을 막지 않는다. 무료 공고의 견적과 주문·구매 권리 경로를 차단한다. 기존 3500·3700번 전액 할인 실습 및 기존 주문 데이터는 유지한다. 3800번 실습의 DB·인증 서버는 루프백 25448·25984번이다.
- 최초 실행 중 포트 확인 함수와 옵션 이름 충돌을 고쳤다. 마감 공고의 신청 오류는 접수 기간을 먼저 검사해 409로 구분했다. 검수 이력 역참조로 발생한 로컬 스냅샷 순환 의존성은 회원 DB와 공개 이력이 있는 데이터를 제외한 뒤 삽입 순서 계산에서만 해당 참조를 제외해 해결했다. 복원 시 외래 키를 끄지 않는다. 회원 DB에는 별도 PostgreSQL 백업 절차가 필요하다.

## 출시 경계

외부 연결·메일·실결제·운영 배포와 main 병합은 진행하지 않았다. 정적 Pages 파일은 그대로다. 외부 참가자 가입과 상용 출시는 보류한다. [설정 예시](../.env.private-beta.example)는 초대 전용 staging의 웹과 작업자에서 `FREE_RECRUITMENT_ENABLED=true`, `PAYMENT_ENABLED=false`, `PAYMENT_PROVIDER=disabled`, `PAYMENT_MODE=OFF`를 함께 쓴다. 결제 키나 별도 TEST 상점이 필요하지 않다. 운영 환경과 결제 혼용은 거부한다.

설정만으로 초대·서비스를 활성화할 수 없다. 전용 DB·인증·증빙 저장소, 승인된 발신 도메인과 수신자, 실제 약관·개인정보·마케팅 및 브랜드·체험단 운영 정책, 외부 실기기 검증과 배포 승인이 남아 있다. `npm run check:beta`는 무료 모집에서 주문·결제 스위치를 제외하고 초대·증빙 승인을 확인한다. 승인 후에만 사용할 DB·HTTPS 점검은 게시 정책, 모집 중단과 웹·서버 모드 일치 여부도 확인한다. 이번에는 격리된 테스트 응답만 사용했다.

## 로컬 검증 방법

Node.js 24, Docker Compose, PostgreSQL 및 로컬 GoTrue, Linux Chromium을 사용했다. 회원은 각자 로컬 인증 절차로 생성한 계정이며 시험 자료만 사용했다. `npm ci` 이후 새 인증 실습 환경은 `npm run auth:up`으로 준비한다. 이번 검증은 기존 `stampy-auth` 컨테이너를 시작하고 격리 스키마를 썼다. `STAMPY_CHROME`은 Chromium 실행 파일 경로로 지정한다. 검증은 타입, 호스팅 빌드와 공개 파일 검사부터 진행한다.

```sh
npm run typecheck
npm run build:phase02
npm run build:production
npm run check:public
npm run test:free
node --test --test-name-pattern="KR 2" tests/journey-browser.test.mjs
node --test tests/journey-safety.test.mjs
node --env-file=.stampy-local/auth.env --test tests/kr-invitations.test.mjs
node --env-file=.stampy-local/auth.env --test tests/kr-launch.test.mjs
APP_ENV=test STAMPY_TEST_PG=1 node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/postgres.test.mjs tests/hosted-browser.test.mjs
```

추가로 아래 표에 적힌 각 `test:` 스크립트를 `npm run`으로 실행했다. `npm run free:preview`로 3800번 실습을 두 번 시작했고 `npm run free:time`과 `npm run free:stop`을 확인했다. 로컬 화면 경로 10개의 응답과 무료 모드 표시, 익명 세션의 가입 상태, 수신함 및 증빙 파일도 대조했다. 외부 설정 없이 실행한 `node scripts/kr-beta-preflight.mjs` 결과는 가입과 무료 모집 모두 `BLOCKED`, 원격 DB·발송·결제는 `NOT_RUN`이다.

브라우저 검증에는 최고 관리자 1명, 서로 다른 브랜드 2곳과 체험단 3명의 독립 Chromium 세션을 썼다. 가입·인증과 관리자 MFA, 미인증 초안, 사업자 검수, 보완 후 승인, 예약과 자동 공개, 신청·취소·선정·체험, 리뷰 보완 및 최종 승인, 스탬프·스티커 지급, 보고서와 재시작을 확인한다. 접근 거부와 중복 요청은 같은 브라우저 세션에서 API로 검사한다. 주요 화면은 너비 320·360·375·390·412·430·768·1024·1440·1920px에서 검사한다. 실제 모바일 기기 시험은 포함하지 않는다.

기존 주문 경로의 재시작 검사에서 `[name=description]`이 브랜드 소개 입력란보다 먼저 생성되는 메타 태그와 일치했다. 계정 폼 내부의 실제 입력값이 복원됐는지 확인하도록 선택자와 대기 조건을 수정했다.

## 최종 결과

**LOCAL PASS · 186건 통과, 실패·취소·건너뜀 각 0건**. 재실행한 검사는 최종 결과만 합산했다. 타입 검사, 두 빌드, 공개 파일 검사는 별도 통과했다.

| 검사 | 통과 |
|---|---:|
| `test:free` 회원·권한·정책·이관 4건 및 무료 모집 브라우저 1건 | 5 |
| 기존 주문 브라우저 KR 2, journey-safety | 1 + 2 |
| `test:beta-safety`, kr-invitations, kr-launch | 13 + 7 + 15 |
| `test:auth`, `test:payments`, `test:rewards`, `test:journey-rules` | 49 + 16 + 17 + 9 |
| `test:infra`, `test:release-security`, `test:cutover`, PostgreSQL·호스팅 모드 브라우저 | 6 + 5 + 4 + 7 |
| `test:phase02`, `test:phase03`, `test:phase04`, `test:phase06`, `test:phase07`, `test:phase08` | 1 + 1 + 2 + 8 + 11 + 1 |
| `test:commercial-e2e`, `test:admin-browser`, `test:business-browser`, `test:reviewer-browser`, `test:phase08-browser` | 2 + 1 + 1 + 1 + 1 |

무료 모집에서는 웹 요청을 보내기 전에 작업자가 예약을 연 것을 DB에서 확인했다. 체험단 3명 중 1명 취소, 1명 선정, 1명 미선정으로 마무리했다. 리뷰는 보완 뒤 두 번째 제출본을 승인했다. 재기동 전후 모두 신청 3건, 최종 승인 1건, 스탬프 원장 1건과 스티커 1개가 유지됐다. 견적·쿠폰 사용·주문·구매 권리·거래 이벤트·결제·모의 PG 기록은 각각 0건이었다. 기존 전액 할인 경로에서는 구매 권리 1건이 정상 사용됐다.

초대 전용 로컬 API 검사에서도 주문과 결제를 중지한 채 다른 계정으로 신청했다. 같은 버전으로 동시에 공개를 요청하면 1건만 성공했다. 다른 조직과 조직 내 일반 담당자의 공개, 중복 신청, 검수 후 매장 인증 또는 정책이 달라진 상태의 신청, 기한이 지난 예약의 개시를 차단했다. 외부 가입·발송·단말·결제는 통과 집계에 포함하지 않았다.
