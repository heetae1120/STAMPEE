# 국내 상용화 4단계 보상·리워드·알림 재검증

**LOCAL PASS** · 중복 제외 233건 통과. 운영 공개와 실제 지급은 보류한다.

[개인 PC 실습](KR_STAGE_4_REPORT.md) · [역할별 가입과 리뷰 승인](JOURNEY_PREVIEW.md) · [거래 메일 작업자](TRANSACTION_NOTIFICATION_GUIDE.md) · [출시 로드맵](LAUNCH_ROADMAP.md)

기준은 GitHub와 로컬이 일치한 `feature/kr-stage-3-payments-recheck`의 `503b7ae6c667f6990ea8123b5fbd173eaee0351e`다. 기존 작업 트리가 깨끗한 상태에서 `feature/kr-stage-4-rewards-recheck`를 만들었다. 기존 5~7단계 코드, 3500·3600번 개인 실습 데이터와 Pages 정적 데모는 유지했다.

## 재현한 오류와 수정

기존 리워드 검사 11건을 통과한 후 별도 PostgreSQL 스키마에서 네 조건을 추가했다. 수정 전에는 네 건이 모두 실패했다. 수정 직후 같은 검사 네 건과 이후 리워드 전체 검사를 통과했다.

| 조건 | 수정 전 | 수정 후 확인한 결과 |
|---|---|---|
| 같은 가격으로 상품 변경 | 열린 화면에서 변경 전 조건으로 요청해도 200 | 리워드샵과 상세 화면은 가격과 상품 버전을 함께 전송한다. 409로 거절되고 차감과 예약은 없다. 최신 정보를 확인한 뒤 다시 신청할 수 있다. 같은 요청 키로 최초 버전을 재전송하면 기존 내역만 반환한다. |
| 대문자 교환 ID로 쿠폰 지급 | 기본 표기로 번호 조회 시 500 | 지급·조회·사용과 알림에 일관된 ID를 쓴다. 이관 전 지급 건은 기존 지급 감사 기록에서 원래 표기를 확인해 본인에게만 번호를 반환한다. |
| 메일 요청 도중 수신 해제 후 즉시 재동의 | 공급자가 429를 반환하면 과거 건이 다시 대기 | 전체 또는 보상 수신 해제 시 해당 건의 재시도를 차단한다. 발송 중이던 건의 성공 접수와 전달 확인은 보존한다. 접수 여부가 불명확하면 별도 확인한다. |
| 보상 이후 다른 활동 101건 발생 | 최근 100건만 가져와 필터링하므로 과거 지급 안내가 사라짐 | 서버에서 그룹과 캠페인을 먼저 적용한다. 선택 범위 일괄 읽음 후 다른 활동 101건과 다른 회원의 읽음 상태가 유지됐다. |

체험단의 교환 내역·알림은 100건, 관리자의 교환 목록은 200건씩 이동한다. 같은 시각에 신청한 201건을 생성해 양쪽에서 동일한 교환 ID 집합을 확인했다. 운영자가 첫 페이지 마지막 신청을 반려한 뒤에도 다음 신청이 누락되지 않았다. 다른 회원의 ID로 본인 목록의 다음 범위를 조회할 수 없다.

## DB와 호환성

[035 이관](../server/migrations/035_reward_delivery.sql)은 `reward_redemptions.item_version`과 `transaction_mail.retry_blocked`를 추가하고 기존 수신 변경 함수를 갱신한다. 001~034 이관, 기존 원장·쿠폰 암호문과 감사 기록은 고치지 않는다. 이전 교환에는 당시 버전을 임의로 채우지 않는다. 구형 API의 배열 응답과 버전 없는 요청 호환성을 유지했다. 가격이 같은 상품 변경까지 감지하려면 새 화면처럼 `versioned=1`로 상품을 조회하고 `expectedVersion`을 전송해야 한다.

[034 → 035 검사](../tests/kr-rewards.test.mjs)에서 이전 스키마에 지급 내역, 원장, 합성 쿠폰과 대기 메일을 넣었다. 미이관 시작 검사 거부, 이관 반복 후 기록 일치, 기존 쿠폰 열람과 수신 해제 처리를 확인했다. [이관·복원 검사](../tests/kr-cutover.test.mjs)에서는 033 백업의 별도 DB 복원, 최신 이관, 회원 데이터와 RLS를 확인했다. 운영 이관은 실행하지 않았다. 실제 적용 전에는 백업·복원, 잠금 시간, 쓰기 중지와 작업자 전환을 별도 점검한다. 035가 적용된 DB에 034 전용 서버를 재연결하지 않는다.

## 역할별 브라우저 결과

- [리워드 검사](../tests/kr-rewards-browser.test.mjs)는 로컬 GoTrue 회원, 관리자 TOTP와 첫 리뷰 승인까지 시험 API로 준비했다. 운영자·브랜드·체험단 2명에게 독립 Chromium 세션을 연결했다. 상품 등록·입고·수정과 변경 확인, 취소·반려·재신청, 합성 쿠폰 지급·열람·숨김·사용 확인, 알림 이동과 일괄 읽음을 화면에서 조작했다. 다른 회원의 교환 조회·취소·번호 열람 404와 브랜드의 리워드 접근 403은 해당 브라우저 세션의 API로 확인했다.
- 리뷰 적립 +3, 교환 3회 −9, 환급 2회 +6으로 최종 잔액은 0이었다. 스티커 1종을 유지했고 재고 변동 기록은 6건, 재고 차이는 0건이었다. 상품 등록, 교환, 취소, 지급, 원장과 운영 화면 주요 조작을 320·360·375·390·412·430·768·1024·1440·1920px에서 확인했다.
- [캠페인 통합 검사](../tests/journey-browser.test.mjs)는 6개 브라우저에서 가입·MFA, 브랜드 검수, 전액 할인 0원 주문, 신청·선정·체험, 리뷰 보완·승인, 보상 중복 방지와 재시작 후 기록을 확인했다.
- [출시 통합 검사](../tests/release-e2e.test.mjs)에서는 로컬 메일 접수 49건, 별도 PostgreSQL 복원과 세션 회수 후 재로그인, 복원 전후 본인 쿠폰 일치를 확인했다. [화면 검사](../tests/release-browser.test.mjs)에서는 64개 화면을 8가지 너비로 검사해 가로 넘침이 없었다.

## 직접 확인하기

개인 PC의 별도 폴더에서 Node.js 24와 Docker Compose v2를 사용한다.

```sh
git clone --single-branch --branch feature/kr-stage-4-rewards-recheck https://github.com/heetae1120/STAMPY.git STAMPY-recheck4
cd STAMPY-recheck4
npm ci
npm run journey:preview -- --owner
```

[가입과 관리자 초대](JOURNEY_PREVIEW.md)부터 [교환 실습](KR_STAGE_4_REPORT.md)까지 진행한다. `.stampy-local/journey/start.html`은 개인용 수신함이다. 가상 계정과 시험용 번호만 쓴다. 이 PC에서만 열리는 `http://127.0.0.1:3500`의 `/rewards`를 켜 둔 채 다른 브라우저의 관리자가 `/admin/rewards`에서 상품명을 바꾼다. 기존 화면에서 교환을 시도하고 **최신 상품 확인**을 누른다. 변경 후 신청한 교환은 `/my/redemptions`에서 조회한다. 종료는 `npm run journey:stop`이다.

## 자동 검사 재현

Linux, Node.js 24.22.3, PostgreSQL 17, 로컬 GoTrue와 Chromium 156을 사용했다. 설치돼 있던 의존성을 사용하고 `STAMPY_CHROME=/usr/bin/chromium`을 지정했다. `npm run auth:up -- --no-recreate --wait`, `npm run typecheck`, `npm run build:phase02`, `npm run build:production` 후 격리된 시험용 스키마와 일회용 Docker 프로젝트에서 실행했다.

| 명령 | 성공 |
|---|---:|
| `npm run test:rewards`, `npm run test:notification-worker` | 17 + 2 |
| `npm run test:members`, `npm run test:campaigns`, `npm run test:journey-rules`, `npm run test:payments` | 6 + 3 + 9 + 16 |
| `npm run test:infra`, `npm run test:cutover`, `npm test` | 6 + 2 + 9 |
| `npm run test:auth`, `npm run test:live-auth`, `npm run test:release-security` | 49 + 14 + 5 |
| `npm run test:phase02`, `npm run test:phase03`, `npm run test:phase04`, `npm run test:phase06` | 1 + 1 + 2 + 8 |
| `npm run test:phase07`, `npm run test:phase07-perf`, `npm run test:phase08` | 11 + 1 + 1 |
| `npm run test:business-browser`, `npm run test:reviewer-browser`, `npm run test:admin-browser`, `npm run test:analytics-browser`, `npm run test:phase08-browser` | 각 1 |
| `npm run test:phase16-17`, `npm run test:rc`, `npm run test:production-readiness`, `npm run test:commercial-e2e` | 33 + 14 + 12 + 2 |
| 아래 PostgreSQL 추가 검사 | 18 |

```sh
APP_ENV=test STAMPY_TEST_PG=1 node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/postgres.test.mjs tests/phase07.test.mjs tests/phase08.test.mjs
```

명령별 최종 실행 합계는 247건이다. 같은 이름으로 두 환경에서 실행한 Phase 07·08 검사 12건과 작업자 검사 2건을 한 번씩만 세면 **233건 통과, 실패·취소·건너뜀·TODO 각 0건**이다. 수정 전 재현과 중간 반복 실행은 합산하지 않았다. `npm run check:public`과 `git diff --check`도 통과했다.

## 출시 경계

5단계 출시 준비의 로컬 재검증을 진행할 수 있다. 외부 시험 및 운영은 **NOT RUN**이다. 공급 계약, 쿠폰 구매·실지급·사용·만료 대사와 분쟁 기준, 실제 발송 도메인·수신·반송 확인, 운영 권한과 복원 훈련, 실기기와 다른 브라우저 검증이 남았다. 외부 서비스 연결, 실제 메일·결제·환불·배송, 유료 가입과 운영 배포, main 병합은 진행하지 않았다.
