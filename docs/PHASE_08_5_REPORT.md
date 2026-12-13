# Phase 08.5 사전 통합 검수 보완 보고서

**검수일 2026-12-13 · Phase 10 누적 코드 기준**

이번에 수행한 사후 검수다. 원래 Phase 08.5가 별도로 완료됐다는 증빙은 찾지 못했다. [Phase 08 기록](PHASE_08_REPORT.md)과 현재 작업 사본을 비교하고 실제 통합 시험을 다시 실행했다. 원래의 수동 QA, 디자인 전수 검사나 결함 대장까지 복원한 것으로 해석하면 안 된다.

## 이력과 확인 범위

- 작업 위치는 `/workspace/STAMPY`다. origin은 `https://github.com/heetae1120/STAMPY.git`이다.
- 시작 시 `git status`는 깨끗했다. `git branch -a`, `git log --oneline -50`, `git remote -v`와 `git ls-remote --symref origin HEAD 'refs/heads/*'`를 대조했다. 로컬 work와 원격 main은 `f2952d9a4aa7d71cdd9c7dcacc006e14af877dde`였고 원격의 다른 브랜치는 기존 04와 08 작업이었다.
- 처음 검사한 `feature/phase-10-commerce-payment`의 HEAD는 `2f0d7cbd81fbb62564d58ae0ce16dfae0d9b7278`이었다. `git rev-list --left-right --count origin/main...HEAD` 결과는 0과 43이었다. 09-A부터 10까지 순서대로 이어지는 미푸시 이력이다.
- 로컬·원격 브랜치와 태그, 도달 가능한 08.5 커밋 제목 및 이 문서의 기존 경로 이력에서 08.5의 독립 마감 근거를 확인하지 못했다. 따라서 아래의 검증 대상은 과거 main에 고정된 소스가 아니라 후속 단계의 변경을 포함한 코드다.

| 단계 | 로컬 브랜치 및 기존 마감 커밋 | 소스와 재검증 근거 |
| --- | --- | --- |
| 08.5 | 별도 브랜치와 당시 기록 미확인 | 기존 02~08 사용자 흐름과 후속 회원 환경 통합 재검수. 신규 기능 개발은 하지 않음 |
| 09-A | `feature/phase-09-a-production-infrastructure` · `1e1f970` · 15건 | `server/postgres.mjs`, `server/worker.mjs`, 이관 010~011. 실 DB 경합·복원, 작업 큐, 호스팅 경계 |
| 09-B | `feature/phase-09-b-authentication` · `fccf7ed` · 9건 | `server/auth`, `app/auth`, 012. 가입·세션·MFA와 역할 변경. 소셜은 대역 |
| 09-C | `feature/phase-09-c-business-verification` · `ab95196` · 7건 | `server/compliance`, `app/compliance`, 013~014. 합성 문서 검수, 동의, 조직별 접근과 보존 |
| 10-A | `feature/phase-10-commerce-payment` · `7c86ac2` | `server/commerce/catalog.mjs`, `pricing.mjs`, `app/commerce/Catalog.tsx`, 015. 가격·옵션·할인·쿠폰 점유와 재견적 |
| 10-B | 같은 브랜치 · `dc8d202` | `orders.mjs`, `gateway.mjs`, `payments.mjs`, `publication.mjs`, 016. Mock 승인·권리·예약 공개·신청과 중복 방지 |
| 10-C | 같은 브랜치 · `2f0d7cb` · 10 전체 12건 | `refunds.mjs`, `finance.mjs`, `app/commerce/Finance.tsx`, 017~018. 잔액 예약·환불 복구·실적 및 대사 |

## 재현과 결과

검증한 제품 코드는 `2f0d7cb`다. `5ca7ed2`에서 두 회귀 검사를 추가했다. 아래는 중복 재실행을 제외한 최종 묶음별 실행 결과다. 여러 데이터베이스에서 같은 시나리오를 반복하는 경우가 있다. 서로 다른 기능 93개의 인증을 뜻하지 않는다.

| 검증 명령 | 통과 | 실패 | 취소·건너뜀 |
| --- | ---: | ---: | ---: |
| `npm run test:infra` | 6 | 0 | 0 |
| `npm run test:auth` | 29 | 0 | 0 |
| `npm run test:pg` | 18 | 0 | 0 |
| `npm run test:hosted` | 1 | 0 | 0 |
| 아래 기존 Node 회귀 명령 | 39 | 0 | 0 |
| **합계** | **93** | **0** | **0** |

```bash
export STAMPY_CHROME=/usr/bin/chromium
node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,admin-browser,business-browser,analytics-browser,reviewer-browser,phase08-browser}.test.mjs
```

Node 24.22.3, npm 11.19.1, Chromium 156 및 두 로컬 PostgreSQL 17.12 인스턴스를 사용했다. 실습 컨테이너를 다시 시작해 GoTrue v2.177.0이 정상 응답하는 것을 확인했다. 55433은 회원 실습, 55432는 일반 DB 검증용이다. 테스트별 전용 스키마와 가상 회원을 썼다.

- `npm run typecheck`, `npm run build:production`, `npm run build:phase02`, `npm run check:public`이 통과했다. 별도 임시 복사본에서 `npm run build`로 공개 데모 47개 경로 및 404 페이지를 생성했다. 공개 배포 파일은 변경하지 않았다.
- `node --env-file=.stampy-local/auth.env scripts/migrate.mjs`와 `npm run db:migrate`로 두 DB에 018까지 적용했다. 일반 DB의 `npm run worker -- --once`와 `npm run backup:drill`이 완료됐다. 복원 비교에는 이관 18개, 표 98개, 감사 이벤트 19건이 포함됐다.
- [회원과 운영 회귀](../tests/auth.test.mjs) 및 [사업자 브라우저](../tests/auth-verification-browser.test.mjs)는 가입·로그인·MFA, 소유자와 다른 조직 접근, 증빙 요청·승인, 열람·재동의, 이후 리뷰·스탬프·리워드를 검증한다.
- [브라우저 A~J](../tests/auth-commerce-browser.test.mjs)는 실제 Chromium 조작과 페이지 내 동일 출처 요청을 함께 사용한다. 0원 프로모션의 PG 미호출, 결제금액 변조, 중복 승인, 전액·부분 취소, 승인 응답 유실 복구, 추가 모집을 확인했다. 시험 승인 53,900원 4건에서 53,900원과 3,000원을 차감한 158,700원을 화면 결과와 대조했다.
- [상거래 DB 시험](../tests/auth-commerce.test.mjs)에는 작업 UUID 재사용과 저장 실패 후 복구 검사가 있다. 추가 검사에서는 서로 다른 두 PostgreSQL 연결을 모두 확보한 뒤 서로 다른 키로 같은 주문에 각각 승인액보다 1원 적은 액수를 요청했다. 예약 1건과 충돌 1건을 확인했다. 완료 후 잔액 1원에 대한 2원 추가 환불은 거절됐다.
- [공급자 시험](../tests/payment-gateway.test.mjs)은 모의 전송 함수로 Toss 요청 구조를 검사했다. 운영 환경은 Mock 선택을 거절하고 두 활성 플래그를 설정해도 모든 모드에서 OFF를 반환했다. 실제 PG 네트워크 요청을 보내지 않았다.

## 우선순위 및 이번 검증의 한계

**P0** · 이번 시험에서 데이터 유실, 교차 조직 접근, 중복 금전 처리 등 즉시 중단할 결함은 재현되지 않았다. 과거 전체 결함이 해소됐다고 단정하지 않는다.

**P1 · 배포 환경의 PDF 생성** · 실제 호스트 Chromium에서 한글 PDF와 CSV 회귀가 통과했다. 별도 Docker 진단은 실패했다. 기존 `stampy:10-worker` 이미지에서 격리 권한을 변경하지 않고 Chromium을 실행하면 namespace 생성이 거절된다. 이 점검은 위의 93건 밖에 있다. 실제 배포 환경에서 비특권 사용자와 브라우저 샌드박스를 유지하고 한글 PDF를 생성·다운로드하기 전까지 해당 구성의 출시를 보류한다.

```bash
docker run --rm --network none --pull=never stampy:10-worker chromium --headless=new --disable-gpu --no-first-run --user-data-dir=/tmp/stampy-qa --dump-dom about:blank
```

운영 키, 실제 PG 왕복과 가맹 심사, 외부 메일·인증·증빙 저장소·국세청, 실제 정산 파일, 운영 DB·배포 및 GitHub Actions 실행은 이번 범위에서 제외했다. 운영 승인 항목은 [별도 확인표](COMMERCIAL_ACTIVATION_CHECKLIST.md)에서 관리한다. 내부 개발의 다음 단계 검토와 실제 상용 승인을 구분한다.
