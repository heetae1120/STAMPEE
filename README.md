# STAMPY 스탬피

## Phase 10 모집 상품과 시험 결제

[최종 보고](docs/PHASE_10_REPORT.md) · [로컬 실습](docs/COMMERCE_ARCHITECTURE.md) · [결제 등록](docs/TOSS_PAYMENTS_SETUP_GUIDE.md) · [검증 기록](docs/PAYMENT_TEST_REPORT.md)

격리된 09-B 회원 실습 환경의 PostgreSQL에 018까지 적용하세요. MFA 관리자 `/admin/commerce`에서 시험 상품을 등록한 뒤 사업자 인증과 캠페인 검토를 완료한 조직 소유자가 `/business/shop`에서 견적을 확인합니다. `/business/orders`에서 Mock 승인과 공개 예약을 분리해 실행합니다. 운영자는 `/admin/orders`와 `/admin/finance`에서 환불과 대사를 확인합니다.

시험 가격·정산·세무 상담은 실제 거래 효력이 없습니다. 토스 외부 테스트와 운영 결제는 미승인입니다. 실제 자료를 입력하지 마세요.

## Phase 09-C 검수와 개인정보

[실습 방법](docs/BUSINESS_VERIFICATION.md) · [기술 보고서](docs/PHASE_09_C_REPORT.md) · [결정할 사항](docs/COMPLIANCE_DECISION_REGISTER.md)

아래 09-B 격리 실습 서버에서 가상 정보만 사용합니다. 기존 실습 DB가 있으면 서버 시작 전 `node --env-file=.stampy-local/auth.env scripts/migrate.mjs`로 018까지 적용합니다. 운영용 빌드 후 `npm run test:auth`로 가입부터 증빙 검수, 재동의와 개인정보 처리까지 확인합니다.

- 브랜드 소유자는 `/business/verification`에서 모의 증빙으로 신청합니다. 운영자는 MFA 후 `/admin/inbox`와 `/admin/verification`에서 검수합니다.
- 회원은 `/account`, 방문자는 `/policies`에서 문서를 확인합니다. 관리자 메뉴는 `/admin/privacy`, `/admin/retention`, `/admin/policies`입니다.
- 수동 승인 후에도 유료 구매·실제 모집 공개는 비활성입니다. 외부 사업자 조회·실제 발송·실증빙 업로드와 자동 파기는 활성화하지 않습니다.

## Phase 09-B 회원 인증 실습

Node 24에서 npm ci, npm run auth:up, GoTrue 상태 확인 후 npm run auth:start를 실행합니다. http://127.0.0.1:3400/signup 에서 가상 회원으로 가입하고 .stampy-local/inbox의 테스트 메일을 확인합니다. PostgreSQL은 임시 저장소이며 GoTrue와 함께 로컬에서만 동작합니다. 운영 인증·실제 소셜 로그인·외부 발송은 활성화하지 않았습니다.

[실행과 수신함](docs/AUTH_PROVIDER_GUIDE.md) · [관리자 초대](docs/ADMIN_AUTHENTICATION.md) · [테스트](docs/AUTH_TEST_REPORT.md) · [결과와 후속 작업](docs/PHASE_09_B_REPORT.md)

## Phase 09-A 운영 기반

Node.js 24에서 npm ci 후 로컬 개발은 `PORT=3000 npm run dev:phase02`, 별도 운영 빌드는 `npm run build:production`을 사용합니다. 기본 개발 서버에서는 개발 계정을 사용하며 결제는 비활성 상태입니다. 공개 데모는 기존 방식으로 유지합니다.

- [결과 및 차단 항목](docs/PHASE_09_A_REPORT.md) · [구조](docs/PRODUCTION_ARCHITECTURE.md) · [로컬 PostgreSQL 실습](docs/POSTGRESQL_MIGRATION_GUIDE.md)
- [외부 서비스 등록 안내](docs/EXTERNAL_SERVICE_SETUP_GUIDE.md) · [체크리스트](docs/INTEGRATION_STATUS.md) · [환경 변수](docs/ENVIRONMENT_VARIABLES.md)

**경험을 모으는 가장 즐거운 모험.** 브랜드 체험단에 참여하고, 리뷰 미션을 완료해 스탬프와 스티커를 모으고, 모은 스탬프를 브랜드 상품으로 교환하는 체험단 플랫폼입니다. 보물지도(Treasure Map)와 스티커북(Sticker Collection)을 하나로 묶은 세계관으로 사이트 전체를 새로 만들었습니다.

**사이트 주소:** [https://heetae1120.github.io/STAMPY/](https://heetae1120.github.io/STAMPY/)

> **공개 사이트는 데모 버전**입니다. 공개 데모의 예시 체험단·신청·리뷰·스탬프·교환은 브라우저에 저장됩니다. 사업자 센터와 캠페인 운영은 아래의 로컬 개발 서버와 별도 데이터베이스에서 확인할 수 있습니다.

## 상용화 1차 설계

기준은 원격 `main`의 `2c7a0b6`입니다. 최신 작업 브랜치 비교, 데모 기능 점검과 1차 결정은 [기본 계획](docs/MASTER_PLAN.md)에 정리했습니다.

- [운영 아키텍처](docs/ARCHITECTURE.md) · [데이터베이스 모델](docs/DATABASE_SCHEMA.md)
- [API 계약과 프론트 전환](docs/API_SPEC.md) · [인증과 권한](docs/AUTH_PLAN.md)
- [주문·결제·환불](docs/PAYMENT_PLAN.md) · [개발 로드맵과 테스트](docs/DEVELOPMENT_ROADMAP.md)

## Phase 08 경험 디자인·디자인 시스템

STAMPY 세계관(빨간 도장 마스코트, 보물지도, 포도색 스탬프, 스티커북)을 지키면서 화면 전체를 한 디자인 시스템으로 정리했습니다. 공용 컴포넌트(`app/components/system.tsx`, `ui-` 접두어), 홈·탐색·리뷰어·사업자·관리자 화면 개선, 서버 승인 뒤 한 번만 나오는 스탬프 적립 연출, 접근성(WCAG 2.2 AA 자동 검사 위반 0)과 모바일 정리, 글꼴 분할 로딩(페이지당 전송량 약 2.7MB → 1.1MB)을 포함합니다.

- [UI/UX 진단](docs/UI_UX_AUDIT.md) · [디자인 시스템](docs/DESIGN_SYSTEM.md) · [브랜드](docs/BRAND_GUIDELINES.md) · [컴포넌트](docs/UI_COMPONENTS.md) · [모션](docs/MOTION_GUIDELINES.md) · [반응형](docs/RESPONSIVE_GUIDELINES.md) · [접근성](docs/ACCESSIBILITY_GUIDELINES.md) · [사용자 여정](docs/USER_JOURNEY_MAP.md) · [이미지 요청서](docs/PHASE_08_ASSET_REQUESTS.md) · [Phase 08 보고](docs/PHASE_08_REPORT.md)
- 화면 규칙은 [DESIGN.md](DESIGN.md), 컴포넌트 미리보기는 `/styleguide`.
- `npm run test:phase08`, `npm run build:phase02` 후 `npm run test:phase08-browser`(`STAMPY_CHROME` 필요).

## Phase 07 분석·리포트

개발 서버 기록만으로 사업자·리뷰어·운영자 분석을 계산합니다. 사업자 센터의 **성과 분석**과 캠페인 **보고서** 탭(재진행 제안, PDF·CSV 결과 보고서), 마이페이지 **활동 통계**, 관리자 콘솔 **분석 센터**(비용·예산, 데이터 정합성, 보고서 이력)를 권한에 따라 사용할 수 있습니다. 로컬 모드의 `/rewards`는 서버 원장·재고로 교환합니다.

- [분석 플랫폼](docs/ANALYTICS_PLATFORM.md) · [KPI 정의](docs/KPI_DEFINITIONS.md) · [데이터 모델](docs/ANALYTICS_DATA_MODEL.md) · [보고서 생성](docs/REPORT_GENERATION.md) · [보고서 접근](docs/REPORT_ACCESS_POLICY.md) · [Phase 07 보고](docs/PHASE_07_REPORT.md)
- `npm run test:phase07`(실제 PDF 확인 포함), `npm run test:phase07-perf`, `npm run build:phase02` 후 `npm run test:analytics-browser`. PDF와 브라우저 테스트는 `STAMPY_CHROME`에 Chromium 경로가 필요합니다.

## Phase 06 관리자 콘솔

`npm run dev:phase02` 후 [개발 계정 선택](http://127.0.0.1:8080/STAMPY/campaign-ops)에서 운영자나 역할별 관리자 계정을 고르고 [관리자 콘솔](http://127.0.0.1:8080/STAMPY/admin)을 여세요. 대시보드, 작업함, 스탬프·리워드, 고객지원·분쟁, 콘텐츠, 운영 설정, 관리자 권한, 감사 로그, 자동화를 권한에 따라 사용할 수 있습니다.

- [관리자 콘솔](docs/ADMIN_PLATFORM.md) · [작업함](docs/ADMIN_WORK_INBOX.md) · [권한 모델](docs/ADMIN_PERMISSION_MODEL.md) · [감사 로그](docs/ADMIN_AUDIT_LOG.md)
- [CMS](docs/CMS_PLATFORM.md) · [고객지원](docs/CUSTOMER_SUPPORT_POLICY.md) · [분쟁](docs/DISPUTE_MANAGEMENT.md) · [자동화](docs/OPERATIONAL_AUTOMATION.md) · [Phase 06 보고](docs/PHASE_06_REPORT.md)
- `npm run test:phase06`으로 서버·DB 흐름과 전체 콘솔 라우트 권한을 검증합니다. `npm run build:phase02` 후 `npm run test:admin-browser`로 Chrome 검증을 실행합니다.

## Phase 04 리뷰어 서비스

Node.js 24에서 `npm run dev:phase02`를 실행한 뒤 [개발 계정 선택](http://127.0.0.1:8080/STAMPY/campaign-ops)에서 리뷰어 계정을 선택하세요. [마이페이지](http://127.0.0.1:8080/STAMPY/my)에서 프로필, 찜, 일정, 리뷰 미션, 등급과 업적을 확인할 수 있습니다. [맞춤 체험단](http://127.0.0.1:8080/STAMPY/experiences?view=recommended)에는 추천 이유가 표시됩니다.

- [리뷰어 서비스](docs/REVIEWER_PLATFORM.md) · [활동 정책](docs/REVIEWER_ACTIVITY_POLICY.md) · [추천 규칙](docs/RECOMMENDATION_RULES.md)
- [등급](docs/REVIEWER_LEVEL_SYSTEM.md) · [업적](docs/ACHIEVEMENT_SYSTEM.md) · [화면 안내](docs/REVIEWER_UI_GUIDE.md) · [Phase 04 구현 보고](docs/PHASE_04_REPORT.md)
- `npm run test:phase04`는 로컬 HTTP·DB와 Phase 03 마이그레이션을 확인합니다. `npm run build:phase02` 후 `npm run test:reviewer-browser`로 Chrome 검증을 실행합니다.

## Phase 03 사업자 센터

Phase 02와 같은 개발 서버에서 [개발 계정 선택](http://127.0.0.1:8080/STAMPY/campaign-ops)으로 들어가 사업자 계정을 선택하세요. [사업자 센터](http://127.0.0.1:8080/STAMPY/business)에서 브랜드·매장 등록, 캠페인 검토 요청, 선정 후보 제출, 체험 진행, 콘텐츠·보고서 확인을 할 수 있습니다. [제휴 페이지](http://127.0.0.1:8080/STAMPY/brands)의 상품·예상 비용·상담은 개발 DB와 연결됩니다.

- [사업자 서비스](docs/BUSINESS_PLATFORM.md) · [업무 흐름](docs/BUSINESS_WORKFLOW.md) · [권한](docs/BUSINESS_PERMISSIONS.md)
- [상품·견적](docs/SERVICE_PRODUCT_POLICY.md) · [화면 안내](docs/BUSINESS_UI_GUIDE.md) · [Phase 03 구현 보고](docs/PHASE_03_REPORT.md)
- `npm run test:phase03`으로 실서버 요청과 DB를 검증합니다. 로컬 화면 빌드 `npm run build:phase02` 후 `npm run test:business-browser`로 Chrome 검증을 실행합니다. Chrome 설치 경로가 다르면 `STAMPY_CHROME`을 지정하세요.

Phase 03 실습과 별도로 위 회원 실습 환경에서 가입·수동 검수·시험 결제를 확인할 수 있습니다. 공개 사이트를 배포하는 변경은 이번 작업에 포함하지 않았습니다.

## Phase 02 로컬 체험단 운영

Node.js 24에서 `npm ci` 후 `npm run dev:phase02`를 실행하세요. [개발 계정 화면](http://127.0.0.1:8080/STAMPY/campaign-ops)에서 운영자·사업자·리뷰어 계정을 선택할 수 있습니다. 체험단과 신청·검수·지급 이력은 파일형 PostgreSQL에 저장됩니다. `npm run test:phase02`로 로컬 HTTP와 DB 흐름을 검증할 수 있습니다.

개발 폴더 `.stampy-local/`과 운영용 API는 공개 데모에 포함되지 않습니다. 가입·실제 로그인·사업자 인증·PG·외부 알림·배송은 후속 과제입니다. [로컬 운영 안내](docs/ADMIN_OPERATION_GUIDE.md) · [Phase 02 구현 보고](docs/PHASE_02_REPORT.md)

## 구조

- `app/` — 현재 프론트엔드 (React 19 + 자체 라우터, esbuild로 페이지별 코드 분할)
  - `pages/` 홈, 소개, 이용 방법, 보물지도, 체험단 목록·상세, 리워드샵·상세, 브랜드 제휴, FAQ, 로그인, 마이페이지(`my/`), 운영 콘솔(`admin/`), 디자인 시스템(`/styleguide`)
  - `art/` 직접 그린 SVG 일러스트: STAMPY 캐릭터, 보물지도, 카테고리 섬, 스티커 27종, 보물상자, 스탬프
  - `api/` 데이터 모델(`types.ts`)과 브라우저에서 실행되는 데모 어댑터(`demo.ts`)
  - `data/` 데모 카탈로그와 FAQ
- `assets/app/` — 빌드 결과 (커밋 대상), 경로별 `*/index.html`과 `404.html`은 빌드가 생성
- `tests/` — 스탬프 원장·교환·검수 규칙 테스트
- `classic.html`, `campaigns.html` — 이전 업체 소개 페이지와 리뷰어 캠페인 페이지 (보존)

설계, 데이터 모델, 비즈니스 규칙, 백엔드 연결 지점은 [docs/SERVICE_DESIGN.md](docs/SERVICE_DESIGN.md)에 정리했습니다.

방문형 체험단의 **내 주변 지도**(`/experiences?view=map`)에는 NAVER Cloud Maps Key ID와 등록된 서비스 주소가 필요합니다. 2026-11-24 기준으로 문서에 인증 설정 수정과 SDK 확인 결과가 기록돼 있습니다. 로드 실패 시 안내와 매장 목록을 표시합니다. [네이버 지도 설정](docs/NAVER_MAPS_SETUP.md)

## 개발과 빌드

Node.js 22 이상과 npm 기준:

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run serve
```

`npm run serve`는 `http://127.0.0.1:8080/STAMPY/`에서 GitHub Pages와 같은 방식(하위 경로, 폴더의 index.html, 404.html 대체)으로 사이트를 띄웁니다. 수정 후 `npm run build`를 실행하고 소스와 빌드 결과를 함께 커밋하세요.

### 데모 데이터 바꾸기

체험단·브랜드·스티커·리워드는 `app/data/catalog.ts`에서 관리합니다. 모집 날짜는 오늘 기준 상대 일수로 정의되어 있어 상태(모집 예정/중/마감)가 항상 의미 있게 보입니다. 사진이 없는 체험단은 "제품 사진 준비 중" 자리표시가 나옵니다. 데모 흐름은 로그인 화면에서 *새 탐험가*, *예시 탐험가*, *운영자*로 시작해 볼 수 있습니다.

### 이전 사이트

이전 업체 소개 페이지(리뷰가 열리는 나무 히어로)는 `classic.html`로 옮겼고 `npm run build:classic`으로 빌드합니다. 후기 데이터는 `src/review-data.ts`에 있습니다. 이전 터널 통합 기록은 `HERO_03_INTEGRATION.md`에 보관되어 있습니다.

## 네이버 지도 활용 계획

현재 캠페인 페이지의 **지도로 보기**에서 방문형 캠페인과 예시 위치를 표시하며, 지도에서 매장을 선택해 상세 화면을 열 수 있습니다. 아래 항목은 향후 검토할 기능입니다.

### 리뷰어용

- **내 주변 체험단**: 위치 제공에 동의한 사용자의 주변 캠페인을 표시하고 거리순으로 정렬합니다.
- **지도와 목록 연동**: 현재 보이는 지도 영역의 캠페인만 목록에 표시하고, 목록 선택 시 해당 핀으로 이동합니다.
- **캠페인별 핀과 정보창**: 업종별 아이콘·색상과 제공 내용·모집 마감일을 표시합니다.
- **캠페인 상세 지도**: 해당 매장을 확대해 위치를 확인할 수 있게 합니다.
- **거리뷰·항공뷰**: 지원되는 지역에서 매장 주변을 살펴볼 수 있게 합니다.

### 운영자용

- **주소로 위치 등록**: 입력한 주소를 좌표로 변환해 매장 핀을 표시합니다.
- **핀 위치 조정**: 지도에서 핀을 옮겨 매장 입구 등의 위치를 수정합니다.
- **지역별 현황**: 등록된 캠페인의 지역별 분포를 지도에 표시합니다.

우선순위는 주소 기반 실제 매장 위치 등록, 캠페인 상세 지도, 내 주변 검색 순으로 검토합니다. 주소 변환은 별도 Geocoding 연동 및 설정 확인이 필요합니다. 실제 캠페인과 주소를 여러 사용자에게 제공하려면 백엔드와 데이터베이스가 필요하며, 위치 정보 사용 시 이용자 동의를 받아야 합니다. 제공 범위·이용 조건·요금은 구현 시 확인합니다.

참고: [네이버 지도 API 예제](https://navermaps.github.io/maps.js.ncp/docs/tutorial-digest.example.html), [네이버 지도 API 문서](https://navermaps.github.io/maps.js.ncp/docs/).
