# STAMPY 국내 상용화 4단계 · 보상 운영과 알림

**LOCAL PASS** · 승인된 리뷰의 스탬프로 교환하고 취소·반려 시 환급받는 흐름, 디지털 쿠폰 지급 및 사용 처리, 알림 수신 선택, 장애 시 중복 발송 방지와 백업 복원을 확인했다. 합성 쿠폰과 로컬 메일 응답을 사용했다. 실제 지급·도착과 상용 출시는 보류한다.

원격 `feature/kr-stage-3-payments`의 `e538e83aca76efc04ebc25b5cc8865d879092da9`를 확인하고 작업 트리가 깨끗한 상태에서 `feature/kr-stage-4-rewards`를 만들었다. [국내 출시 로드맵](LAUNCH_ROADMAP.md)의 4단계를 기준으로 기존 서버와 React 화면을 보완했다. 마이그레이션 001~034와 기존 회원, 원장, 정적 데모 및 운영 승인 설정은 유지했다.

## 내 PC에서 확인하기

아래 명령은 [4단계 재검증과 035 이관](KR_STAGE_4_RECHECK.md)을 포함하는 브랜치 기준이다. 이 문서의 최초 검증 결과와 기준 커밋은 당시 기록으로 유지한다.

개인 PC에 Node.js 24, Docker Compose v2와 Chromium 계열 브라우저를 준비한다. 새 폴더에서 확인하려면 아래 명령을 사용한다. Windows PowerShell에서는 `npm.cmd`를 사용할 수 있다.

```sh
git clone --branch feature/kr-stage-4-rewards-recheck --single-branch https://github.com/heetae1120/STAMPY.git STAMPY-rewards
cd STAMPY-rewards
npm ci
npm run journey:preview -- --owner
```

기존 실습을 보존하며 새 버전을 따로 시험하려면 위처럼 새 폴더를 사용한다. 같은 폴더의 3500번 실습 DB는 실행 시 035까지 이관되므로 먼저 백업하고 이후 구버전을 같은 DB에 연결하지 않는다. 기존 3500번 실습을 이어가려면 같은 작업 폴더와 Docker 볼륨을 유지하고 해당 브랜치에서 실행한다. 다른 폴더의 실습 데이터는 자동으로 합치지 않는다. 종료 명령은 `npm run journey:stop`이다. 개인용 3500번 서버를 띄운 PC에서 아래 링크를 연다. 3600번 회원 서버와 Pages 데모는 별도로 유지한다.

1. [통합 실습 2~4절](JOURNEY_PREVIEW.md)을 따라 별도 브라우저 프로필로 최고 관리자·브랜드·체험단을 준비한다. `.stampy-local/journey/start.html`에서 개인용 초대와 인증 링크를 확인한다. 관리자에게는 인증 앱이 필요하다. 실제 개인정보·비밀번호·쿠폰 번호를 실습에 사용하지 않는다.
2. **브랜드**는 [브랜드 센터](http://127.0.0.1:3500/business)에서 수동 사업자 검수, 공고 검토와 시험 쿠폰 0원 주문을 거쳐 모집한다. 체험단 신청, 선정, 체험 완료와 리뷰 검수까지 진행한다. **체험단**은 [스탬프 원장](http://127.0.0.1:3500/my/stamps)의 리뷰 승인 적립과 [스티커북](http://127.0.0.1:3500/my/stickerbook)을 확인한다.
3. **관리자**는 [스탬프·리워드](http://127.0.0.1:3500/admin/rewards)에서 새 상품을 등록한다. 아직 쓰지 않은 상품 ID, 가상 상품명, 필요 스탬프 1개, 디지털 쿠폰, 가상 공급처와 부담 주체, 공개를 선택한다. 재고 조정에서 1개와 입고 사유를 기록한다. 최근 인증이 필요하면 [계정 설정](http://127.0.0.1:3500/account)에서 새 앱 인증 코드를 확인한다.
4. **체험단**은 [리워드샵](http://127.0.0.1:3500/rewards)에서 상품을 신청하고 **이 교환 내역 보기**를 연다. **관리자**는 예약 1개, 남은 재고 0개를 확인한다. 체험단이 교환 취소를 누르면 재고와 잔액이 복구된다. 다시 신청해 관리자가 사유와 함께 반려하면 [교환 내역](http://127.0.0.1:3500/my/redemptions)에 반려 사유가 표시된다.
5. 세 번째 신청에는 **관리자**가 교환 처리에서 미래의 유효기간과 임의로 만든 시험용 영문·숫자 조합 8자 이상을 입력한다. 지급 확정은 되돌릴 수 없다. **체험단**은 [보상과 업적](http://127.0.0.1:3500/my/notifications?group=rewards)에서 지급 알림을 열어 해당 교환의 번호를 조회하고 숨긴다. **관리자**가 지급 완료 목록에서 사용 확인을 누르면 이후 번호 조회가 차단된다.
6. 수신 설정을 확인할 때는 4번의 재신청 전에 **보상과 업적**을 해제하고 저장한다. 이후의 교환·반려는 내역에 남고 새 보상 알림은 생기지 않는다. 다시 동의하면 이후 발생분부터 적용된다. 전체 활동 알림과 마케팅 수신은 계정 설정에서 따로 관리한다.
7. **관리자**는 [운영 설정](http://127.0.0.1:3500/admin/settings)에서 재고 경고 기준과 교환 허용을 확인한다. [시스템 및 외부 연동](http://127.0.0.1:3500/admin/operations)에서 재고 차이·음수 잔액·메일 접수를 확인한다. 로컬 접수 기록은 받은 편지함에 도착하지 않는다.

## 발견한 문제와 변경 사항

| 영역 | 재현한 동작과 처리 |
|---|---|
| 원장 | 환급을 적립으로, 운영 차감을 교환으로 표시했다. `server/queries.mjs`와 `server/reviewer-activity.mjs`에서 기존 분석의 원장 분류를 재사용해 적립·차감·환급·보정을 구분했다. |
| 보정·입고 | 동일 키에 사유가 바뀌어도 성공으로 응답했다. PostgreSQL에서 요청 키별로 순서를 보장하고 담당자·대상·수량·사유가 다르면 거절한다. |
| 신청·결정 | 재요청에서 일부 내부 필드가 노출되거나 다른 쿠폰·기한·반려 사유도 이전 성공으로 응답했다. `server/rewards.mjs`와 `server/vouchers.mjs`에서 반환 필드를 제한하고 같은 내용만 재처리로 인정한다. 다른 회원의 교환 조회·취소·번호 열람은 404로 처리한다. |
| 운영 | 고정 재고 경고값을 운영 설정과 통일했다. 예약·지급 누계·재고 증감 합계를 나란히 표시한다. 업무함에서 해당 교환으로 이동한다. 보상 관리의 최근 MFA와 기존 권한 검사를 함께 적용한다. |
| 수신 설정 | 교환 알림이 보상 그룹을 벗어나고 대기 중인 발송이 남았다. `app/data/notification-groups.ts`에서 그룹을 공유하고 설정 변경을 감사 기록에 남긴다. 신청·취소·반려·지급·사용 확인은 본인 교환으로, 보정은 원장으로 연결한다. |
| 발송 | `server/transaction-mail.mjs`에서 접수 전과 429 재시도 전에 수신 자격을 확인한다. 중복 접수 번호는 확인 보류로 남긴다. 운영자에게 현재 환경의 상태별 건수와 실패·반송·접수 불명 최근 20건을 식별 정보 없이 보여 준다. |
| 회귀 | 첫 인증 회귀에서 신규 회원의 `/me/activity` 응답에 원장 합계가 추가된 문제가 1건 발생했다. 대시보드 전용으로 범위를 줄이고 기존 인증 검사 14건을 다시 통과했다. |

기존 스탬프 원장과 재고 증감 기록은 추가만 한다. 신규 테이블과 데이터 이전은 없다. 외부 전달이 불확실하면 자동 재전송하지 않는다. 전송을 시작한 요청은 회수할 수 없다. 입고와 지급의 실제 증빙 대조, 접수 번호 검증·재발송 판단은 [작업자 안내](TRANSACTION_NOTIFICATION_GUIDE.md)를 따른다.

## 검증 근거

- [새 서버 검사 10건](../tests/kr-rewards.test.mjs)에서 동일 요청 3개 동시 처리, 최종 재고 1개 경쟁, 취소와 반려 경합, 재시도 충돌, 가격 변경, 교환 중지, 쿠폰 노출 방지, 수신 설정, 반송·응답 유실·중복 접수, 관리자 MFA 만료를 확인했다. 보정량은 합성 시험 자료다.
- [새 Chromium 검사 1건](../tests/kr-rewards-browser.test.mjs)에서 가입·MFA·브랜드 검수·0원 주문·리뷰 승인까지는 로컬 API로 진행하고 각 계정의 세션을 별도 브라우저에 연결했다. 최고 관리자·브랜드·체험단 2명으로 상품 등록, 재고 입고, 교환 3회, 취소·반려, 수신 선택, 지급·번호 열람·숨김·사용 확인과 장애 표시를 검증했다. 접근 거절은 같은 브라우저에서 API로 확인했다.
- 리뷰 승인 +3, 교환 3회 −9, 환급 2회 +6, 잔액 0, 스티커 1종 유지, 재고 기록 6건, 재고 차이 0건을 확인했다. 상품 등록·교환·취소·지급·원장·운영 화면에서 320, 375, 390, 430, 768, 1024, 1440, 1920px 너비를 검사했다.
- [캠페인 통합 검사](../tests/journey-browser.test.mjs)로 별도 6개 브라우저의 역할별 업무와 앱·작업자·DB·GoTrue 재시작을 확인했다. [출시 통합 검사](../tests/release-e2e.test.mjs)는 로컬 거래 메일 49건을 처리하고 전용 시험 스키마를 별도 DB에 복원했다. 세션 회수 뒤 Chromium에서 다시 로그인해 본인 교환에서 열어 본 합성 쿠폰이 복원 전과 일치했다.

## 실행 환경과 검사 결과

Linux, Node.js 24, npm 11, Docker Compose v2, PostgreSQL 17, 로컬 GoTrue와 Chromium을 사용했다. 로컬 인증 환경이 없으면 `npm run auth:up`으로 별도 시험 DB를 준비한다. 이번에는 가동 중인 로컬 인증 환경에 격리 시험 스키마를 만들었다. `STAMPY_CHROME=/usr/bin/chromium`을 사용했다. `npm ci`, `npm run typecheck`, `npm run build:production`, `npm run build:phase02`를 실행했다. 빌드 결과물은 로컬 검사에만 사용했다. `npm run check:public`과 `git diff --cached --check`를 통과했다.

| 실행한 명령 | 최종 통과 |
|---|---|
| `npm run test:rewards` | 11 |
| `npm run test:payments`, `npm run test:campaigns`, `npm run test:members`, `npm run test:journey-rules` | 10 + 3 + 5 + 8 |
| `npm test`, `npm run test:infra` | 9 + 6 |
| `npm run test:auth`, `npm run test:live-auth`, `npm run test:release-security` | 49 + 14 + 5 |
| `npm run test:phase02`, `npm run test:phase03`, `npm run test:phase04`, `npm run test:phase06` | 1 + 1 + 2 + 8 |
| `npm run test:phase07`, `npm run test:phase07-perf`, `npm run test:phase08` | 11 + 1 + 1 |
| `npm run test:reviewer-browser`, `npm run test:business-browser`, `npm run test:admin-browser`, `npm run test:analytics-browser`, `npm run test:phase08-browser` | 각 1 |
| `npm run test:phase16-17`, `npm run test:commercial-e2e`, `npm run test:phase12-5` | 32 + 2 + 5 |
| `npm run test:rc`, `npm run test:production-readiness`, `npm run test:payment-contract`, `npm run test:marketing` | 14 + 12 + 7 + 2 |

위 명령별 최종 실행 합계는 224건이다. 중복 8건은 결제 계약 검사 7건과 출시 브라우저 검사 1건이다. 테스트 이름 기준 **216건 통과, 실패·건너뜀·취소·TODO 각 0건**이다. 결함 재현용 첫 실행과 반복 검사는 합계에서 제외했다.

## 출시 전 남은 범위

외부 서비스와 실기기 검증은 **NOT RUN**이다. 공급처 계약·비용 부담·정산, 실쿠폰 유효성·사용·만료·분쟁 절차, 실제 발신 도메인과 수신·반송 증명, 수신 정책과 운영자 대응 승인이 필요하다. 실결제, 실제 지급·메일, 유료 가입, 운영 배포 및 main 병합을 진행하지 않았다. 5단계의 로컬 출시 준비를 진행할 수 있다. 공개 베타와 상용 출시에는 별도 검증과 승인이 필요하다.
