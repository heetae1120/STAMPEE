# 국내 상용화 9단계 · 무료 모집 서버 전환 준비

**내부 개발과 로컬 검증 완료. 외부 초대 베타와 정식 운영은 차단 중이다.** 후속 10단계 카카오·네이버 일반 가입의 내부 개발을 진행할 수 있다. 이 브랜치로는 실제 가입 사이트가 열리지 않는다.

원격 `feature/kr-stage-8-5-free-recruitment`의 `3c16ab0c99c70e8406a4986bc2212c420002a2a6`을 기준으로 `feature/kr-stage-9-infrastructure`를 만들었다. 기존 소유자 카카오 시험 환경의 034는 과거 기록이다. 현재 버전을 외부에서 재조회하거나 데이터를 가져오지 않았다. main, Pages, 운영·시험 서버, 실제 DB와 DNS를 변경하지 않았다.

## 배포와 운영

- [배포·복구 절차](KR_STAGE_9_DEPLOYMENT.md)와 [Render 구성](../deploy/render-private-beta.yaml)에 신규 초대 전용 웹과 상시 작업자를 분리했다. PR과 자동 배포를 끄고, 비관리자 이미지에서 실행한다. Git SHA·웹 주소·역할·브랜치·격리된 staging 설정이 다르면 차단한다. 이미지에 런타임용 비밀값을 넣지 않는다.
- [설정 예시](../.env.private-beta.example)에서 `PRIVATE_BETA_ENABLED=true`, `FREE_RECRUITMENT_ENABLED=true`, `PUBLIC_SIGNUP_ENABLED=false`, `PAYMENT_ENABLED=false`, `PAYMENT_PROVIDER=disabled`, `PAYMENT_MODE=OFF`를 유지한다. 토스 키는 금지한다. 발송과 증빙은 승인 전 꺼 둔다. 초대 환경 승인 기록이 비어 있어 플래그만으로 외부 가입을 열 수 없다.
- `npm run check:deployment`와 `npm run check:beta`는 승인값이 없는 상태에서 각각 `BLOCKED`로 종료했다. DB·HTTPS·메일 요청 없이 검사했다. 승인 후 배포 직전 점검은 이관 이력, 전용 실행 권한, 개발 데이터 혼입, Auth 직접 가입 차단, 증빙 버킷 비공개 여부를 검사한다. 실제 연결은 미실행이다.
- 최고 관리자의 `/admin/operations`에 현재 UTC 시간대 한 구간과 직전 23개 시간 구간의 가입·인증, 모집, 신청, 웹·작업자 실패를 표시한다. DB 대기 건수, 예약 지연, 인증메일 접수·전달·문제와 기존 작업자 신호, 긴급 중지 및 재개 절차를 연결했다. 설정 감지와 외부 연결 검증을 구분한다. 입력 거절·중복·제한도 집계하므로 모두 시스템 장애로 해석하지 않는다.
- [037](../server/migrations/037_operations.sql)은 고정된 유형·사유별 24개 슬롯을 재사용한다. 요청 본문·URL·키·회원 식별자를 저장하지 않는다. 업무 트랜잭션이 취소된 뒤 별도로 집계하며 DB 단절 동안 누락된 건수는 복구하지 않는다. 전환용 데이터 내보내기에서는 집계를 제외한다.
- 일시적인 DB 단절은 웹에서 상세 내용을 제거한 503으로 응답한다. 작업자는 연결을 새로 만들고 이력·대상·권한을 다시 확인한다. 재연결 간격은 최대 15초이며 처리 중 쓰기를 그대로 재전송하지 않는다. 작업 큐는 한 주기 20건까지 처리한다. 프로세스 자체가 죽으면 호스트에서 재기동해야 한다. Render의 실제 복구 동작은 미검증이다.

## 결함 수정과 장애 검증

| 재현 조건 | 수정 또는 확인 결과 |
|---|---|
| 033·034에서 이관 후 이전 권한만 유지 | 새 표의 RLS와 권한 누락으로 기동 검사 실패를 재현했다. 이관·복원 후 소유자가 `scripts/identity-grants.sql`을 다시 적용한다. 037의 INSERT·UPDATE 누락도 거절한다. 기존 SQL은 변경하지 않았다. |
| 새 DB와 과거 DB, 다른 버전으로 기동 | PG 17에서 001~036 설치 후 037을 확인했다. 034에서 035 보상 배송, 036 무료 모집, 037 집계를 순차 적용했다. 잘못된 대상, 이력 누락·불일치, 이관 중 SQL 오류와 연결 종료, 동시 재시도 및 재실행을 검증했다. |
| 백업 후 다른 DB에 복원 | 합성 자료의 `pg_dump -Fc`와 `pg_restore` 전후 행을 비교했다. 최고 관리자 권한 54개, 카카오 연결, 회원·조직·모집·신청, 주문·보상, 기존 공고의 유료 분류를 보존했다. 별도 사본 수정이 원본에 영향을 주지 않았다. |
| DB·증빙 접근 | 실제 앱 역할과 RLS, 조직별 조회 및 다운로드 권한, 기한·재사용 거부, 암호문 복구를 확인했다. 비공개 버킷 확인 후 읽기·쓰기, 타 프로젝트 및 리디렉션 차단, 새 형식 키의 전송 방식을 모의 응답으로 검증했다. |
| DB 단절과 작업자 중단 | 로컬 TCP 연결을 차단해 503과 자동 재연결을 확인했다. 무료 공고 시작 시 DB 세션을 종료하고 재처리 후 공개 감사 기록 1건을 확인했다. 만료 예약 처리 중 실제 작업자를 강제 종료해 변경과 감사 기록의 동시 취소를 확인했다. 마지막 신호 시각을 121초 전으로 옮겨 지연 판정 후 재시작했다. 기한이 지난 공고는 다시 열리지 않고 한 번만 마감됐다. |
| 동시 공개와 동일인 중복 신청 | 각 두 요청 중 200 한 건, 409 한 건이었다. 사용자별·조직별 접근 거부와 작업 큐 중복 부재를 확인했다. |
| 메일 오류·계정 복구 | 로컬 GoTrue와 내부 수신함에서 두 역할의 가입·인증, 중복·재발송·비밀번호 재설정, 세션 만료, 정지·복구·탈퇴, 관리자 MFA와 초대 만료·재사용 방지를 확인했다. 서명한 모의 웹훅의 반송·중복, 발송 거절과 응답 불명을 대조했다. 외부 발송은 없었다. |
| 환경 혼용과 화면 | 불완전한 무료 베타에 TEST 상점을 안내하던 오류를 수정했다. 실습에서 예약 지연 조회에만 모집 시계를 적용하고 초대·중지 경로는 실제 시간 기준을 유지한다. 운영 총괄·일반 회원에게 최고 관리자용 집계를 제공하지 않는다. |

## 로컬 자동 검증

Node.js 24.22.3, Docker Compose, PostgreSQL 17, GoTrue, Linux Chromium에서 수행했다. `npm ci`, `npm run typecheck`, `npm run build:phase02`, `npm run build:production`, `npm run check:public`, `npm run auth:up` 모두 성공했다. 인증 환경에는 실제 주소와 키를 쓰지 않는다. `npm run auth:up`으로 로컬 이미지를 준비한 뒤 신규 테스트만 한 번에 실행하려면 `npm run test:stage9`를 사용한다. Chromium 경로는 `STAMPY_CHROME`으로 지정할 수 있다.

**최종 로컬 196건 통과, 실패·건너뜀·취소 각각 0건.** 아래 실행 집합의 Node 테스트만 한 번씩 합산했다. 중간 실패와 재시도, 빌드·설정 검사, 별도 Docker 이미지 검증은 합계에 더하지 않았다.

| 실행한 명령 | 통과 |
|---|---:|
| `npm run test:infra` · `npm run test:beta-safety` · `npm run test:cutover` | 6 + 13 + 4 |
| `npm run test:free` · `npm run test:beta` · `npm run test:launch` | 5 + 8 + 16 |
| `npm run test:release-security` · `node --test tests/journey-safety.test.mjs` | 5 + 2 |
| `npm run test:stage9` | 17 |
| `npm run test:auth` · `npm run test:payments` · `npm run test:rewards` · `npm run test:journey-rules` | 49 + 16 + 17 + 9 |
| `npm run test:phase06` · `npm run test:phase08` · `npm run test:admin-browser` · `npm run test:phase08-browser` | 8 + 1 + 1 + 1 |
| `node --test --test-name-pattern="KR 2" tests/journey-browser.test.mjs` | 1 |
| `npm run test:activation-security` · `npm run test:commercial-e2e` | 8 + 2 |
| `APP_ENV=test STAMPY_TEST_PG=1 node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/postgres.test.mjs tests/hosted-browser.test.mjs` | 7 |

두 Docker 이미지를 로컬에서 빌드했다. 읽기 전용·네트워크 차단 상태에서 비관리자 실행, 설정 누락 시 기동 거부, 작업자 한글 PDF 생성을 확인했다. 실제 Render의 템플릿 수락, 인스턴스 자원 및 자동 재기동은 별도 검증 대상이다.

## 역할별 브라우저 검증

무료 모집과 기존 전액 할인 주문을 각기 최고 관리자 1명, 브랜드 2곳과 체험단 3명의 독립 Chromium 세션으로 검증했다. 관리자 MFA, 브랜드 등록, 미인증 초안, 사업자 검수, 공고 보완·승인, 예약 공개·자동 마감, 신청 3명 중 취소 1명·선정 1명·미선정 1명, 체험 완료와 리뷰 보완 후 승인을 확인했다. 스탬프 원장과 스티커가 각각 한 번 기록되고 관리자 현황과 브랜드 보고서가 일치했다. 앱·작업자·DB·GoTrue 재시작 후에도 계정과 완료 내역이 유지됐다.

무료 모집에서 상품 버전·견적·쿠폰 사용·주문·결제·권리·매출 기록은 0건이었다. 전액 할인 주문에서는 권리 1건을 소진했다. 초대 발급과 가입은 별도 브라우저 시나리오이며 초대와 무료 모집의 결합은 로컬 API에서 검증했다. 주요 화면의 320·360·375·390·412·430·768·1024·1440·1920px 검사를 통과했다. 별도 64개 화면 검사는 8개 폭에서 가로 넘침이 없었다.

## 외부 진입 조건

**외부 미실행 5개 검증 범위**는 로컬 집계에서 제외한다.

1. 신규 Render 웹·작업자 배포, HTTPS, 중단과 복구
2. 관리형 Supabase DB·Auth·Storage의 격리, 접근 차단과 별도 복원
3. DNS와 Resend 발신자 검증, 허용 주소 수신·반송 및 실제 웹훅
4. 실기기와 다른 브라우저 엔진의 가입·신청, 개인정보·보안 검수
5. 승인된 외부 참가자 모집과 전체 운영 리허설

대표자가 [발신 도메인·예산과 운영자 정보](EXTERNAL_SETUP_REQUIRED.md), [약관·개인정보 기준](BETA_POLICY_DRAFTS.md), 담당자·참가자 범위와 중지 기준을 확정한 뒤 각 외부 작업을 승인해야 한다. 외부 검증과 [출시 점검](LAUNCH_RUNBOOK.md)을 마친 뒤에만 초대 베타를 진행한다. 공개 무료 서비스는 일반 가입·사업자 확인·정책 적용과 별도의 공개 승인이 필요하다. 실결제·상품 지급은 계속 차단한다.
