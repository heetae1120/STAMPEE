# 국내 7단계 · 역할별 화면과 회귀 검사

[6단계 재검증본에서 이어진 최신 7단계 보고서](KR_STAGE_7_RECHECK.md) · 아래는 최초 검사 당시의 기록이다.

**로컬 완료 · 실제 브라우저별 호환성은 부분 완료**

[수정 전후 32장](UI_UX_AUDIT.md#같은-화면에서-비교하기) · [모바일 검사](MOBILE_QA_REPORT.md) · [통합 시나리오와 DB 복구](KR_STAGE_6_REPORT.md) · [8단계 판정](BETA_READINESS.md)

| 영역 | 변경 전 | 이번 적용 |
|---|---|---|
| 홈·보물지도 | 첫 행동이 지도 탐색에 집중 | 서버 모드에서 체험단 찾기와 브랜드 등록을 분리하고 기존 지도·마스코트를 유지했다. 모집 중·72시간 내 마감·최근 7일 신규와 빈 결과를 구분한다. 초대 전용 목록에는 로그인 경로가 있다 |
| 가입·로그인 | 유형 선택과 이메일 인증 복귀 단서 부족 | 3단계 진행, 인증 대기 복귀와 재요청, 사용 불가 소셜 안내, 역할·주소별 초대 코드를 적용했다. 인증 후 기존 로그인과 초기 프로필을 거쳐 각 화면으로 자동 이동한다 |
| 모집 탐색 | 지역·채널이 상세 필터 안에 있음 | 검색·카테고리 옆에 지역과 채널을 배치했다. 부분 지역 검색, 지도 전환 시 선택 유지, 마감·신규 표시와 상세 혜택·마감 요약을 추가했다 |
| 체험단 | 신청과 리뷰 기한을 각각 찾아야 함 | 마이페이지에 상태별 활동과 리워드 경로, 남은 리뷰 일수·시간을 추가했다. 기존 스탬프·스티커북·리워드의 공통 탐색을 사용한다. 낮은 화면에서는 하단 고정 신청을 숨긴다 |
| 브랜드 | 등록 전 선행 작업이 불명확하고 대표 사진은 URL 입력만 가능 | 브랜드 등록·인증·검수와 주문 안내, 5단계별 설명, 이미지 선택·제거와 최종 미리보기, 임시저장·재개, 신청자 비교와 후보 제출, 진행률과 리뷰 현황을 연결했다. 복제 시에도 이미지를 검증한다 |
| 관리자 | 회원·사업자 검수와 전체 실적이 여러 화면에 분산 | 서버 집계로 회원 유형·인증 대기·전체 모집·신청·노쇼를 표시한다. 최고관리자에게 시스템·검수·주문·재무 바로가기를 제공한다. 기존 신고·제한·재고·지급과 작업자 화면을 유지한다. 실시간 외부 서비스 정상 여부는 인증하지 않는다 |

기존 그래픽과 색상·서체를 사용했다. 정적 데모의 샘플을 회원 DB에 넣지 않았다. PC와 모바일의 입력, 터치, 모달, 이미지, 스크롤과 마감 문구를 확인했다. [화면 감사](UI_UX_AUDIT.md)는 변경 전에 기록한 문제점과 이전 Phase 08 기록을 함께 보존한다.

## 이번 실행의 검증 근거

Linux, Node.js 24, Docker Compose, PostgreSQL 17, 로컬 GoTrue, Chromium을 사용했다. `npm ci --cache /workspace/.stampy-npm-cache --prefer-offline --no-fund --no-audit`가 성공했다. 기본 캐시 쓰기 제한 때문에 캐시 위치만 바꿨다. `npm run typecheck`, `npm run build:production`, `npm run build:phase02`와 `npm run check:public`을 통과했다.

**이번 작업의 최종 실행 묶음 258건, 테스트 이름 기준 250건 성공, 실패·취소·건너뜀·TODO 각 0건**이다. 결제 계약 7건과 출시 브라우저 1건은 다른 묶음과 중복이다. 수정 중 발생한 실패와 별도 반복 실행, 설치 시도와 사전 설정 진단, 140개 화면 조합을 테스트 수에 더하지 않았다. 5단계 기록을 합산하지 않았다.

| 명령 | 성공 |
|---|---|
| `npm run test:cutover`, `npm run test:beta`, `npm run test:ux` | 2 + 5 + 1 |
| `npm run test:infra`, `npm run test:members`, `npm run test:campaigns` | 6 + 5 + 3 |
| `npm run check:launch` | 9 + 1 + 5 + 2 |
| `npm run test:auth`, `npm run test:live-auth`, `npm run test:phase16-17` | 49 + 14 + 33 |
| `npm run test:journey-rules`, `npm run test:payments`, `npm run test:rewards` | 8 + 10 + 11 |
| `npm test`, `npm run test:phase02`, `npm run test:phase03`, `npm run test:phase04`, `npm run test:phase06` | 9 + 1 + 1 + 2 + 8 |
| `npm run test:phase07`, `npm run test:phase07-perf`, `npm run test:phase08`, `npm run test:phase12-5` | 11 + 1 + 1 + 5 |
| `npm run test:reviewer-browser`, `npm run test:business-browser`, `npm run test:admin-browser`, `npm run test:analytics-browser`, `npm run test:phase08-browser` | 각 1 |
| `npm run test:rc`, `npm run test:production-readiness`, `npm run test:marketing`, `npm run test:payment-contract` | 14 + 12 + 2 + 7 |
| `npm run test:release-load`, `npm run test:release-pdf`, `STAMPY_PAGED_IMAGE=stampy:kr67-paged npm run test:rc-pdf` | 1 + 1 + 2 |
| 아래 PostgreSQL·호스팅 묶음 | 11 |

```sh
export STAMPY_CHROME=/usr/bin/chromium
STAMPY_TEST_PG=1 node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/postgres.test.mjs tests/seo.test.mjs tests/hosted-browser.test.mjs tests/hosted-connection.test.mjs
```

새 환경에서는 `npm ci` 후 `npm run auth:up`으로 로컬 인증 환경을 준비한다. 이관 시험은 전체 이력의 `8cae410` Git 객체와 `postgres:17-bookworm` 로컬 이미지가 필요하다. PDF 검사는 로컬 `stampy:14-paged` 런타임에 `cc416df`의 서버·앱·PDF 점검·폰트를 복사한 별도 이미지로 실행했다. 이 이미지를 배포하지 않았다. 출시 검사는 타입·운영 빌드·공개 파일·출시 중단·보안·상용 흐름을 포함한다. 별도 3700번 서버는 `npm run beta:preview`로 띄워 11개 경로의 HTTP 200과 상태·비로그인 목록·색인 차단을 확인하고 `npm run beta:stop`으로 종료했다. 보호 화면 HTML 200과 데이터 접근 성공은 구분했다.

## 수정 후 재검증

- 속도 차이로 파일 선택 전 입력창이 없는 경우가 발생해 실제 요소를 기다리게 했다. 업로드·초안·최종 미리보기·게시 후 표시를 재검사했다.
- 비교표와 신청자 항목의 선택자가 겹쳐 후보 체크박스를 찾지 못했다. 두 구조를 분리하고 비교표 열기·닫기와 후보 선정 검사를 추가했다.
- 임시 DB 주소의 문자열 조합이 비밀값 검사에 걸렸다. 무작위 비밀번호를 URL 속성에 런타임으로만 할당했다. 검사 규칙을 바꾸지 않았다.
- 신청자 제외 상태명, 인증 전 403과 다른 조직 404, 운영 승인 응답의 중첩 위치를 실제 계약과 대조했다. 인증된 두 번째 브랜드와 중복 소비·탈퇴·취소 거절을 별도로 검증했다.
- 관리자 모바일 바로가기를 줄바꿈하고 크기 변경과 첫 로드를 분리 측정했다. 키보드와 터치의 한계는 모바일 보고서에 명시했다.

**미검증과 차단** · `npm run check:cutover`는 소유자 시험 환경변수가 없는 로컬에서 예상대로 BLOCKED였다. Render 접속 및 다른 엔진 설치의 403, 실제 Supabase RLS·스토리지·메일·소셜 왕복·외부 복구를 성공으로 집계하지 않았다. 실제 결제·기프티콘·마케팅·운영 배포를 하지 않았다.
