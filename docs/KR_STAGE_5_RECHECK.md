# 국내 상용화 5단계 출시 준비 재검증

**LOCAL PASS** · 중복 제외 270건 통과, 최종 실패·건너뜀·취소 0건. 외부 베타와 상용 출시는 보류한다.

[개인 PC에서 세 역할로 실습하기](KR_STAGE_5_REPORT.md#직접-확인하기) · [제한 가입](BETA_OPERATION_PLAN.md) · [장애 대응](LAUNCH_RUNBOOK.md) · [로드맵](LAUNCH_ROADMAP.md)

GitHub와 로컬의 `feature/kr-stage-4-rewards-recheck`가 `59366f6821fc0e5645f1f7853d9f5f278365c837`로 일치하는 것을 확인한 뒤 `feature/kr-stage-5-launch-readiness-recheck`를 만들었다. 기존 5~7단계 구현을 유지했다. 새 DB 이관은 없다. 기존 자료를 사용할 때는 [035 이관](KR_STAGE_4_RECHECK.md)을 먼저 확인한다. 3500번 통합 실습, 3600번 회원 서버 및 GitHub Pages 데모의 데이터를 옮기지 않았다.

## 발견한 문제와 변경 결과

기존 출시 점검 서버 9건과 브라우저 1건을 통과한 상태에서 추가한 6개 사례가 수정 전에 실패했다. 초대 관련 두 사례는 수정 후 HTTP 가입 요청을 실제 PostgreSQL 잠금에서 기다리게 하는 통합 검사로 강화했다. 복원본 문제는 별도의 복구 검사에서 재현했다.

| 대상 | 수정 전 관찰 | 수정 후 검증 |
|---|---|---|
| 관리자 세션, 운영 설정 조회, 모집 중지 저장 | 중지 전에 예약 공고를 공개하고 구매 권리를 소진할 수 있었다. | 세 경로 모두 공고 예약과 권리 배정을 유지했다. 모집만 재개한 뒤 다음 업무 요청에서 공개·소진됐고 가입은 계속 중지됐다. 다른 업무 요청과 작업자는 중지 확정 전까지 실행된다. |
| 같은 주소의 허용 기록을 기다리는 가입 | 대기 중 기한 경과 또는 가입 중지 이후에도 이전 시점의 조건을 쓸 수 있었다. | 잠금 획득 뒤 중지 상태와 DB 시각을 검사한다. 기한 경과는 403, 중지는 503을 반환했고 회원은 만들어지지 않았다. 중지 중 미사용 허용을 철회할 수 있다. |
| 거래 메일 점검 | 지연된 대기가 누락되고 장기 처리 건의 요약과 목록이 달랐다. | 현재 환경에서 예정 시각보다 10분 넘게 지연된 대기와 5분 넘게 처리 중인 건을 모두 표시했다. 미래 예약·정상 처리 중·보류를 포함한 5건 중 2건만 점검 대상으로 집계했다. 자동 재발송은 추가하지 않았다. |
| PostgreSQL 복원 훈련 | 복원본에서 작업자를 막아도 신규 접수 설정은 원본처럼 열려 있었다. | 시험 대상 확인 후 일곱 설정을 한 트랜잭션에서 중지 상태로 맞췄다. 변경분만 이력을 남겼고 재실행 시 설정 버전이 유지됐다. 원본 설정·버전은 그대로였다. |

관리자 화면에서 잘못된 설정과 누락 항목을 구분하고 교환 중지의 적용 방향을 바로잡았다. 설정 버전이 바뀌면 이전 입력을 재사용하지 않는다. 일괄 중지에 필요한 최고 관리자 권한·최근 MFA·버전 검사와 서비스별 별도 승인은 유지했다.

## 브라우저 및 복구 훈련

- [최고 관리자·브랜드·체험단·방문자](../tests/kr-launch-browser.test.mjs)를 별도 Chromium 프로필로 실행했다. 인증 앱 확인, 가입 허용 4건·철회 2건·가입 2건, 유형 불일치와 회원의 운영자 접근 거부, 일괄 중지 1건을 확인했다. 제한 가입 실습에서 결제 기록은 0건이었다.
- 중지 후 기존 회원으로 로그인하고 실습 환경을 재시작했다. 교환만 재개한 뒤 체험단의 교환 중지 안내가 사라지고 방문자의 가입 제한과 나머지 여섯 설정이 유지됐다. 관리자 제어 화면을 320·360·375·390·412·430·768·1024·1440·1920px에서 확인했다.
- [분리 복원](FINAL_RECOVERY_DRILL.md)에서 복원본의 세션과 인증 링크를 폐기하고 거래 메일 2건, 인증 발송 2건, 전환 작업 1건을 격리했다. 거래 메일 발송 호출은 0회였다. 복원한 로컬 GoTrue와 Chromium에서 다시 로그인해 가입·교환·선택 분석 차단과 점검 안내, 기존 합성 쿠폰 열람을 확인했다.
- 카드를 사용한 검사는 모의 PG, 인증은 로컬 수신함을 사용했다. PDF 작업자 중단·재시도·재기동과 권한별 보고서 조회를 확인했다.

## 최종 검사 결과

| 검사 범위 | 통과 |
|---|---:|
| 출시 점검 서버 15, 브라우저 1, 보안 5, 통합·복원 2 | 23 |
| 회원 6, 캠페인 3, 여정 규칙 9, 결제 16, 리워드 17 | 51 |
| 인증 49, 가입·계정 관리 14 | 63 |
| 환경 전환 2, 초대 베타 5, 화면 검수 1 | 8 |
| 인프라 6, 출시 후보 14, 운영 준비 12, 연결 설정 2, SEO·PostgreSQL·호스팅 화면 9 | 43 |
| 소셜·결제 모의 흐름 | 33 |
| 로컬 부하 1, PDF 1, 격리 PDF 작업자 2 | 4 |
| 데모 9, 과거 단계 및 역할별 브라우저 30, 측정 2, 카테고리와 지도 4 | 45 |
| 합계 | **270** |

최종 실행 로그에서 테스트 이름과 통과 수를 대조했다. 최초 재현, 포트 충돌, 동일 검사의 반복 실행, 화면 크기별 반복과 빌드는 합계에 넣지 않았다.

## 재현 환경과 명령

Linux, Node.js 24, Docker Compose, PostgreSQL 17, 로컬 GoTrue와 Chromium 156을 사용했다. 새 작업 폴더라면 `npm ci`로 의존성을 준비한다. 외부 서비스 설정이 없는 셸에서 실행한다. 3501번 포트를 공유하는 실습 검사를 겹쳐 실행했을 때 한 차례 시작에 실패했다. 해당 검사는 아래처럼 차례로 실행한다.

```sh
export STAMPY_CHROME=/usr/bin/chromium
npm run auth:up -- --no-recreate --wait
npm run build:phase02
npm run check:launch
npm test
for suite in members campaigns journey-rules payments rewards auth live-auth cutover beta ux \
  infra rc production-readiness phase16-17 release-load release-pdf marketing \
  phase02 phase03 phase04 phase06 phase07 phase07-perf phase08 \
  business-browser reviewer-browser admin-browser analytics-browser phase08-browser
do
  npm run "test:$suite" || exit 1
done
node --test tests/hosted-connection.test.mjs
APP_ENV=test STAMPY_TEST_PG=1 node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/seo.test.mjs tests/postgres.test.mjs tests/hosted-browser.test.mjs
node --test --test-concurrency=1 tests/phase12-5.test.mjs tests/atlas-browser.test.mjs
STAMPY_PAGED_IMAGE=stampy:kr5-recheck-035 npm run test:rc-pdf
```

`check:launch`는 타입 검사, 운영용 빌드, 공개 파일 검사, 출시 점검, 보안, 통합·복원 검사를 실행한다. 운영용 빌드는 배포하지 않았다. 마지막 명령은 이 환경의 로컬 PDF 이미지 이름이다. 기존 `stampy:kr67-paged`에 서버·앱·PDF 검사 스크립트를 복사해 네트워크 없이 빌드했다. 다른 환경에서는 같은 소스의 `worker-paged` 이미지를 지정한다.

## 공개 전 남은 일

- **외부 스테이징 미실행** · 전용 HTTPS 호스트와 관리형 DB·인증, 발신 도메인과 승인된 주소 수신·반송, 원격 백업 복구와 경보 전달, 실제 기기와 다른 브라우저 엔진 확인이 남았다.
- **운영 공개 보류** · 사업자 정보와 약관·개인정보 정책, 운영 관리자와 장애 대응 책임자, 실제 결제·환불·정산 및 리워드 공급처 대사를 범위별로 승인하고 검증해야 한다. [대표자 결정 항목](EXTERNAL_SETUP_REQUIRED.md)을 참고한다.
- 이번 작업에서 외부 공급자 연결, 실제 발송·결제·환불·지급, 외부 참가자 초대, 운영 배포와 main 병합을 진행하지 않았다.
