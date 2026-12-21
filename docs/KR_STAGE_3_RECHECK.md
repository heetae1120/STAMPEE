# 국내 상용화 3단계 결제·구매 권리 재검증

[실습 순서와 정산 입력 예시](KR_STAGE_3_REPORT.md) · [권리 정책](CAMPAIGN_ENTITLEMENT_POLICY.md) · [환불 규칙](REFUND_POLICY_ENGINE.md) · [정산 대사](PAYMENT_RECONCILIATION.md) · [로드맵](LAUNCH_ROADMAP.md)

**LOCAL PASS** · 중복 제외 219건 통과, 최종 실패·건너뜀·취소·TODO 각 0건. 외부 결제나 운영 공개는 승인하지 않았다.

## 검증 기준

`feature/kr-stage-2-campaigns-recheck`의 원격과 로컬이 `4fc5530413da9bd2f91ed26a39b59b17ed533a53`으로 일치했고 미커밋 변경은 없었다. 이 커밋에서 `feature/kr-stage-3-payments-recheck`를 만들었다. 원래 이관 SQL, 승인 원금, 기존 사용자 데이터, 정적 Pages 자산과 운영 활성화 설정을 유지했다.

## 재현한 문제와 수정 결과

기존 결제 검사 10건은 처음부터 통과했다. [추가한 API 검사](../tests/kr-payments.test.mjs)에서 아래 1~4번을 각각 실패로 재현했다. 수정 후 네 검사가 통과했다. 전액 환불 뒤 이전 창에서 재요청하는 조건을 추가해 5번을 발견하고 API와 브라우저에서 다시 검증했다.

| 상황 | 수정 전 | 수정 후 |
|---|---|---|
| 1. 예약한 모집이 한 번도 열리지 않고 마감 | 예약 상태가 계속 남음 | 공고를 마감하고 권리는 미사용 상태로 운영 검토에 보낸다. 권리 소진과 자동 환불은 0건이다. 모집 미달 대상에서 제외한다. |
| 2. 시작 시 환불 심사로 공개가 보류된 주문을 전액 환불 | 공개 경고와 정산 차이 경고가 모두 남음 | 권리 회수와 함께 해당 공개 경고만 닫고 정산 차이 경고는 보존한다. |
| 3. PG 잔액이 내부 기록과 다를 때 모집 연장 | 신청이 제한된 상태에서 모집 기간 변경 가능 | 연장·재개에 해당 주문의 소진 권리와 거래 상태를 확인한다. 거래 불일치 시 409, 모집 중지 시 503을 반환한다. 재조회와 중지 해제 후 재개해도 소진은 총 1회다. |
| 4. 거절 응답에 승인 시각이나 취소 내역 등 상충하는 근거가 있음 | 주문 취소로 확정돼 새 결제가 가능해짐 | 기존 주문을 확인 중으로 유지하고 재주문과 권리 발급을 막는다. 모의 PG 조회로 기존 승인 1건을 복구했다. |
| 5. 전액 환불 뒤 이전 화면에서 공개 요청 재전송 | 200 응답과 함께 새 공개 경고가 생김 | 409로 거절하고 처리한 업무를 다시 열지 않는다. |

예약이 지나도록 실제 모집이 시작되지 않은 경우는 [예약에서 마감으로 넘어가는 기존 규칙](CAMPAIGN_STATE_MACHINE.md)을 적용했다. 후속 조치는 운영자 검토로 남겨 뒀다. 실제 환불률이나 영업 정책은 확정하지 않았다.

## 역할별 브라우저 결과

[결제 브라우저 검사](../tests/kr-payments-browser.test.mjs)는 로컬 GoTrue로 가입·로그인하고 TOTP와 사업자·공고 승인을 시험 API로 준비했다. 세션마다 독립 Chromium 프로세스를 사용했다. 주문과 환불은 화면으로 조작하고 타 조직 접근, 이미 열린 신청서와 과거 공개 요청의 거절은 브라우저 안에서 같은 세션으로 API를 호출해 검사했다. 주요 조작을 320·360·375·390·412·430·768·1024·1440·1920px에서 확인했다.

- **브랜드**가 53,900원 주문을 결제 전에 취소했을 때 모의 거래는 0건이었다. 새 견적으로 다시 주문하고 승인하자 거래 1건과 구매 권리 1건이 생겼다. 부분 환불 3,900원 후 순결제와 추가 요청 가능액은 각각 50,000원이었다. 예약 때 권리를 유지하고 모집을 열 때 1회 사용했다.
- **다른 조직과 체험단**의 주문 조회는 각각 404와 403이었다. 다른 브랜드의 환불 요청은 404, 구매 브랜드의 운영 재무 접근은 403이었다.
- **운영자**가 정산 예정 49,100원과 확인 입금 49,000원의 차이 −100원을 확인했다. 새 자료로 49,100원을 입력하자 일치했고 두 기록이 모두 보였다. 이후 잔액 50,000원까지 환불해 누적 취소액 53,900원, 순결제 0원을 확인했다. 세 번째 자료로 취소 누계와 입금 0원을 맞춘 후에도 기존 참여자 보호 경고는 유지됐다.
- **기존 신청자와 신규 신청자**를 분리했다. 전액 환불 전 신청자의 신청 완료 기록은 유지됐다. 전에 신청서를 열어 둔 다른 회원의 새 신청은 403이었다. 새로고침 후에는 신청 양식 대신 중단 안내가 보였다.
- **별도 주문**에서 상충하는 거절 응답을 재조회하고 예약한 뒤 모집을 열지 않고 기한을 넘겼다. 브랜드와 운영자가 미사용 안내를 확인하고 전액 환불했다. 승인·발급·환불 각 1회, 소진 0회였다. 전액 환불 후 재공개 요청은 거절됐다.

한국 시각 자정에 3,900원을 환불한 별도 검사에서 전날 순결제는 53,900원, 당일은 −3,900원, 전체는 50,000원이었다. 주문일 기준 정산은 전날 주문에 연결됐다. 별도 [캠페인 검사](../tests/journey-browser.test.mjs)에서 6개 브라우저로 가입·MFA·수동 검수, 0원 주문, 신청부터 리뷰 보상, 재기동 후 기록 유지까지 확인했다.

## 실행 방법

Node.js 24, Docker Compose v2와 Chromium이 필요하다. 새 작업 폴더는 `npm ci`로 준비한다. 개인 PC에서 `npm run journey:preview -- --owner --mock-card`로 시작하고 `npm run journey:stop`으로 종료한다. [관리자 초대와 가입](JOURNEY_PREVIEW.md) 후 [모의 결제 실습](KR_STAGE_3_REPORT.md)을 따른다. 실습은 같은 PC의 3500번에서만 진행한다. 이메일 인증과 초대는 비공개 파일로 확인한다. 3600번 회원 서버에서는 결제를 활성화하지 않는다.

자동 검사는 Linux, Node.js 24.22.3, PostgreSQL 17, 로컬 GoTrue, Chromium 156에서 실행했다. 저장소에 설치된 의존성을 사용했다. 외부 설정이 없는 셸에서 `STAMPY_CHROME=/usr/bin/chromium`을 내보내고 `npm run auth:up -- --no-recreate --wait`로 별도 인증 환경을 준비했다. `npm run typecheck`, `npm run build:phase02`, `npm run build:production`을 통과했다. 기존 실습 볼륨과 분리된 스키마 및 일회용 프로젝트에서 검사했다.

| 검사 명령 | 성공 |
|---|---:|
| `npm run test:payments` | 16 |
| `npm run test:members`, `npm run test:campaigns`, `npm run test:journey-rules` | 6 + 3 + 9 |
| `npm run test:infra`, `npm test` | 6 + 9 |
| `npm run test:auth`, `npm run test:live-auth`, `npm run test:release-security` | 49 + 14 + 5 |
| `npm run test:rewards`, `npm run test:phase16-17` | 11 + 33 |
| `npm run test:rc`, `npm run test:production-readiness`, `npm run test:payment-contract` | 14 + 12 + 7 |
| `npm run test:phase02`, `npm run test:phase03`, `npm run test:phase04`, `npm run test:phase06` | 1 + 1 + 2 + 8 |
| `npm run test:phase07`, `npm run test:phase07-perf`, `npm run test:phase08` | 11 + 1 + 1 |
| `npm run test:reviewer-browser`, `npm run test:business-browser`, `npm run test:admin-browser`, `npm run test:analytics-browser`, `npm run test:phase08-browser` | 각 1 |
| `npm run test:commercial-e2e` | 2 |
| 아래 결제 회귀 재실행 | 17 |
| **명령별 마지막 결과 합계** | **243** |
| **테스트 이름 중복 제외** | **219** |

```sh
node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/auth-commerce.test.mjs tests/auth-commerce-browser.test.mjs tests/journey-card.test.mjs
```

`test:payment-contract`의 7건과 추가 결제 재실행 17건은 다른 묶음과 중복됐다. 최초 재현 실패와 중간 재실행 횟수는 최종 집계에서 제외했다. `test:commercial-e2e`에서 64개 화면을 8가지 너비로 검사했고 가로 넘침은 없었다. 별도 PostgreSQL로 복원하고 다시 로그인했다. `npm run check:public`과 `git diff --check`도 통과했다.

## 보류한 검증과 출시 조건

- 웹훅·결제 계약과 인증 관련 검사는 로컬 대역을 사용했다. 실제 PG 상점의 승인·취소·수수료·입금 원본 대사, 실제 이메일 수신, 외부 인증 및 외부 DB는 검증하지 않았다. 다른 브라우저 엔진과 실제 모바일 기기도 미검증이다.
- 실제 가격과 세금, 환불 기준, 거래 차이와 미개시 예약 처리 책임, 운영자 승인 절차를 확정해야 한다. [외부 서비스 등록 목록](EXTERNAL_SERVICES_FINAL_REGISTER.md)과 [상용 활성화 승인표](COMMERCIAL_ACTIVATION_CHECKLIST.md)를 따른다.
- 유료 가입, 실결제·실환불·실입금, 실메일, 운영 배포와 main 병합은 진행하지 않았다.
