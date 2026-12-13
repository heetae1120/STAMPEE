# STAMPY

## Phase 10 인수인계

[판매 구조](docs/COMMERCE_ARCHITECTURE.md)와 [검증 결과](docs/PHASE_10_REPORT.md)를 기준으로 한다. 테스트 상품은 관리자가 선택해 등록한다. 상담 상품, 판매 견적, 승인·환불 이력과 스탬프 보상은 분리한다. 거래 키나 실제 개인정보를 커밋하지 않는다. 운영 결제와 배포는 비활성이다.

UI를 만들거나 고치기 전에 반드시 DESIGN.md를 읽고, 규칙과 다르게 해야 하면 먼저 물어볼 것.

## 관리자 콘솔 (Phase 06)

- 관리자 기능은 서버에서 권한을 검사할 것. 새 `/admin/console/*` 라우트는 `admin(method, pattern, permission, fn)`으로 등록하고, 기존 `/admin`·`/manage`·`/business` 경로를 추가하면 `server/admin-permissions.mjs` 매핑에도 넣을 것(없으면 403).
- 적용된 마이그레이션은 고치지 말고 새 파일을 추가할 것. 원장·감사 로그 등 append-only 테이블을 수정·삭제하는 코드를 만들지 말 것.
- 자동화는 표시와 중복 없는 알림만 할 것. 승인·반려·제재·분쟁 종결·스탬프 회수·재고 조정·캠페인 종료를 자동으로 하지 말 것.
- 콘솔 CSS 접두어는 `ac-`. 검증: `npm run test:phase06`, `npm run test:admin-browser`.

## 분석·리포트 (Phase 07)

- 지표는 `server/analytics/kpi.mjs`의 정의 하나로만 계산할 것. 공식을 바꾸면 `METRIC_VERSION`을 올리고 `docs/KPI_DEFINITIONS.md`를 고칠 것. 분모 0은 null(계산 불가).
- 서버 기록만 집계하고 데모 데이터와 섞지 말 것. 요청 실패 시 데모 숫자로 대체하지 말 것. 수집하지 않는 값(방문자, SNS 조회, 매출·ROAS·ROI)을 만들지 말 것. 리뷰의 긍정·부정·평점을 성과 기준으로 쓰지 말 것.
- 사업자 응답·보고서에 리뷰어 식별 정보, 운영 메모, 내부 단가, 다른 조직 데이터를 넣지 말 것. 다른 조직 id는 404. 내부 비용은 `cost.read`/`cost.manage`.
- 내보내기·다운로드는 `server/analytics/exports.mjs`(CSV 수식 차단·BOM)와 기록·한도·감사를 거칠 것. 보고서는 스냅샷이며 공개 링크를 만들지 말 것. 인쇄용 HTML만으로 PDF 완료라고 하지 말 것.
- 분석 CSS 접두어는 `an-`. 검증: `npm run test:phase07`, `npm run test:phase07-perf`, `npm run test:analytics-browser`.

## 디자인 시스템 (Phase 08)

- 공용 화면 조각은 `app/components/system.tsx`(`ui-` 접두어, `app/styles/system.css`)를 먼저 쓸 것. 새 색·간격·글자 크기를 만들지 말고 `base.css` 토큰을 쓸 것. 규칙: DESIGN.md, 설명: `docs/DESIGN_SYSTEM.md`.
- 숫자·상태·인기·남은 수량을 화면에서 만들지 말 것. 로딩은 `Skeleton`, 빈 상태·오류는 `StateView`(데모 데이터로 대체 금지).
- 보상 연출(`app/reviewer/StampGrant.tsx`)은 서버 원장의 승인 적립 뒤에만, 계정별로 한 번만, 건너뛸 수 있게, 동작 줄이기를 지켜서 보일 것. `docs/MOTION_GUIDELINES.md`.
- 입력칸 테두리는 `--field-line`, 넘치는 표는 `ScrollArea`로 감쌀 것. `docs/ACCESSIBILITY_GUIDELINES.md`.
- 검증: `npm run test:phase08`, `npm run build:phase02` 후 `npm run test:phase08-browser`.

## Phase 09-A 운영 기반

[환경 구분](docs/PRODUCTION_ARCHITECTURE.md)과 [작업자](docs/WORKER_ARCHITECTURE.md)를 확인한다. 개발 전용 진입점과 운영 진입점을 분리한다. 운영 라우트를 추가할 때는 익명 GET 허용 목록·인증·서버 권한·데이터 격리를 함께 검토한다. DB 변경 후 PGlite와 실제 PG 양쪽에서 검증한다. 검증 결과의 로컬·모의·외부 범위를 구분한다.

## Phase 09-B 회원 화면

app/auth/Gate.tsx와 app/styles/auth.css는 인증 실습과 승인된 staging에서 사용한다. /login과 /admin-login을 분리하고 /account에서 세션과 정책 이력을 관리한다. 기존 회원 역할·멤버십과 운영자 권한을 서버에서 확인한다. 미설정 소셜 버튼은 비활성 상태다. [실행 방법](docs/AUTH_PROVIDER_GUIDE.md)과 [인계](docs/PHASE_09_B_REPORT.md)를 참조한다.
