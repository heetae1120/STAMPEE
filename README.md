# STAMPEE 스탬피

## 운영·개발 사이트

[두 도메인 배포 및 검증 절차](docs/TWO_SITE_RELEASE.md) · 운영 `stampee.co.kr`은 `main`, 개발 `dev.stampee.co.kr`은 `develop`을 사용하도록 준비했습니다. 도메인 루트용 공개 예시 빌드는 `npm run build:catalog`, 회원 서버 빌드는 `npm run build:production`입니다. 실제 배포와 회원 가입 활성화는 별도로 확인해야 합니다.

## 국내 12단계 · 무료 공개 베타 준비

[실행 및 검증](docs/KR_STAGE_12.md) · [인증 메일과 DNS](docs/KR_STAGE_12_MAIL.md) · [키츠노드 운영 문안](docs/KR_STAGE_12_POLICY_DRAFTS.md) · [소셜 검수 준비](docs/KR_STAGE_12_SOCIAL_REVIEW.md)

기존 운영 대기 모드는 회원 DB와 분리된 안내 화면을 제공합니다. 일반 가입 및 실결제는 꺼져 있습니다. 기존 시험 프로젝트 식별자는 유지합니다.


[국내 8.5~11단계 통합 검증](docs/KR_MAIN_INTEGRATION.md) · 무료 모집, 서버 전환 준비, 카카오·네이버 가입, 사업자 인증 및 정책 관리를 `main`에 통합했습니다. 외부 서비스와 운영 배포는 보류 중입니다.

## 국내 상용화 11단계 · 사업자 인증과 운영 정책

[개발 결과와 실습 순서](docs/KR_STAGE_11_REPORT.md) · [테스트 결과](docs/KR_STAGE_11_TEST_REPORT.md) · [사업자 검수](docs/BUSINESS_VERIFICATION.md) · [정책 게시](docs/SERVICE_POLICY_MANAGEMENT.md)

**격리 로컬 실습 전용**. Node.js 24와 Docker Compose v2 환경에서 `npm ci` 후 `npm run social:preview`를 실행합니다. 서로 다른 브라우저 프로필로 [브랜드 신청](http://127.0.0.1:3900/business/verification), [관리자 검수](http://127.0.0.1:3900/admin/verification), [운영 기준과 약관](http://127.0.0.1:3900/admin/policies), [체험단 재동의](http://127.0.0.1:3900/my)를 확인하세요. 합성 자료만 사용하고 `npm run social:stop`으로 종료하세요.

039 이관이 필요합니다. 로컬 PostgreSQL과 Chromium에서 `npm run auth:up` → `npm run build:production` → `npm run test:stage11`로 검증합니다. 사업자 조회는 모의 응답이며 운영 문안, 실제 서류 접수, 외부 연동, 결제 및 배포는 보류 중입니다. 기존 Pages 데모에는 서버 기능이 없습니다.

## 국내 상용화 10단계 · 카카오·네이버 일반 회원가입

**격리 로컬 검증용입니다. 일반 가입은 기본 비활성입니다.** [작업 결과](docs/KR_STAGE_10_REPORT.md) · [가입과 연결 정책](docs/KR_STAGE_10_SOCIAL_AUTH.md) · [검증 결과와 화면](docs/KR_STAGE_10_TEST_REPORT.md) · [외부 승인과 복구](docs/KR_STAGE_10_ACTIVATION.md)

Node.js 24와 Docker Compose v2를 준비하고 `npm ci` 후 `npm run social:preview`를 실행하세요. [로그인](http://127.0.0.1:3900/login)에서 가상 카카오·네이버 계정을 선택하고 가입하세요. 브랜드와 체험단은 **서로 다른 가상 계정**과 브라우저 프로필을 사용하세요. 관리자 최초 초대는 실행한 컴퓨터의 `.stampy-local/social/start.html`에서 확인합니다. 실제 정보는 입력하지 마세요. `npm run social:stop`으로 종료하며 재시작해도 이 환경의 데이터는 유지됩니다.

`npm run auth:up` → `npm run build:production` → `npm run test:stage10` → `npm run test:social-free` 순서로 Chromium에서 재현할 수 있습니다. PostgreSQL 17과 로컬 GoTrue를 사용합니다. 소셜 공급자는 로컬에서 모의하며 결제는 OFF입니다. 기존 Pages 데모·소유자 카카오 시험·초대 전용 베타는 각각 독립입니다. 10단계는 038까지 이관했습니다. 외부 공급자 검증과 네이버 검수, 약관 및 배포 승인은 보류 중입니다.

## 국내 상용화 9단계 · 무료 모집용 서버 전환 준비

**로컬 검증 가능 · 외부 초대와 운영 배포 보류.** [9단계 결과](docs/KR_STAGE_9_REPORT.md) · [전용 웹·작업자 배포와 복구](docs/KR_STAGE_9_DEPLOYMENT.md) · [대표자 준비 항목](docs/EXTERNAL_SETUP_REQUIRED.md)

소유자 카카오 시험과 별개인 외부 초대 베타를 준비했다. 무료 공고에 PG 상점이나 토스 키가 필요하지 않다. 전용 [Render 템플릿](deploy/render-private-beta.yaml)은 적용하면 비용이 발생할 수 있다. 현재 승인 기록과 실제 연결이 없어 기동을 차단한다. 기존 GitHub Pages와 소유자 시험 서버는 그대로 유지한다.

Node.js 24, 로컬 Docker Compose v2와 PostgreSQL 17 이미지, Chromium을 준비한 뒤 저장소 루트에서 다음을 실행한다. 9단계 테스트는 외부 계정이나 기존 DB를 사용하지 않는다.

```sh
npm ci
npm run auth:up
npm run build:production
npm run test:stage9
npm run test:free
npm run test:beta
```

`npm run check:deployment`는 오프라인 설정 검사다. [예시](.env.private-beta.example)만으로는 `BLOCKED`가 정상이다. DB 최신 이력은 037이다. 이관·복원 후 소유자 세션에서 `scripts/identity-grants.sql`을 다시 적용하고 앱 역할로 권한·RLS 검사를 통과해야 한다. 최고 관리자는 `/admin/operations`에서 실제 작업자 신호, 접수 실패 집계와 대기 건수를 확인한다.

## 국내 상용화 8.5단계 · 결제 없는 무료 모집

서로 다른 브랜드와 체험단이 로컬 인증 서버에 가입해 같은 공고에서 모집하고 신청할 수 있다. 무료 모집은 상품·쿠폰·견적·주문·구매 권리를 만들지 않는다. 사업자 인증과 운영자 검수는 유지한다. GitHub Pages는 기존 정적 데모이며 외부 참가자 접속과 운영 배포는 보류 중이다.

Node.js 24와 Docker Compose v2가 있는 PC에서 외부 서비스 환경변수를 넣지 않고 실행한다.

```sh
npm ci
npm run free:preview
```

1. **관리자**는 `.stampy-local/free/start.html`에서 최초 초대를 수락하고 [관리자 로그인](http://127.0.0.1:3800/admin-login)에서 인증 앱을 등록한다.
2. **브랜드·체험단**은 별도 브라우저 프로필에서 [회원가입](http://127.0.0.1:3800/signup)한다. 서로 다른 `@stampy.test` 주소를 쓴다. 각 프로필에서 위 수신함 파일을 새로고침해 인증 후 [로그인](http://127.0.0.1:3800/login)한다.
3. [브랜드 센터](http://127.0.0.1:3800/business)에서 사업자 인증과 공고 검토를 요청한다. 관리자가 각각 승인하면 소유자가 공고 현황에서 **무료 모집 공개 또는 예약**을 선택한다. 체험단은 [모집 목록](http://127.0.0.1:3800/experiences)에서 신청하고 [마이페이지](http://127.0.0.1:3800/my)에서 확인한다.

위 주소는 실행한 PC 전용이다. 실명·실제 서류를 입력하거나 수신함을 공유하지 않는다. 다른 터미널에서 `npm run free:stop`으로 종료한다. 다음 실행 때 계정과 공고가 유지된다. [합성 입력 예시와 검증 결과](docs/KR_STAGE_8_5_REPORT.md) · 자동 검증 `npm run test:free`

## 국내 상용화 8단계 · 외부 비공개 베타 준비

[통합 검증과 8.5~11단계 구현 현황](docs/KR_MAIN_INTEGRATION.md) · [과거 소유자 전용 시험 기록](docs/KR_STAGE_8_REPORT.md)

GitHub Pages에는 기존 D안 정적 데모를 유지한다. 서버 기능을 확인하려면 아래 실습을 실행한다. 저장소의 코드 통합은 외부 서비스 활성화나 운영 배포를 승인하지 않는다.

[8단계 검증 결과](docs/KR_STAGE_8_RECHECK.md) · [정책 검토용 워드 파일](docs/BETA_POLICY_WORKSHEET.docx) · [운영자 결정표와 검토 문안](docs/BETA_POLICY_DRAFTS.md) · [외부 설정 순서](docs/EXTERNAL_SETUP_REQUIRED.md)

현재 발신 도메인이 없고 운영 정책은 초안이다. 관리자의 **시스템·연동 상태 → 외부 초대 준비**에서 인증메일 집계와 정책 초안을 확인할 수 있다. 아래 실습은 개인 PC의 가상 수신함을 사용한다.

**로컬 실습 가능 · 외부 초대와 배포 보류**. [7단계 재검증과 실행 명령](docs/KR_STAGE_7_RECHECK.md) · [6단계 이관과 복원](docs/KR_STAGE_6_RECHECK.md) · [세 역할로 직접 사용하기](docs/BETA_READINESS.md) · [변경 전후 PC와 모바일](docs/UI_UX_AUDIT.md#7단계-재검증) · [모바일 검사](docs/MOBILE_QA_REPORT.md)

Node.js 24와 Docker Compose v2를 준비한다. 통합본 작업 폴더에서 외부 서비스 설정이 없는 셸로 실행한다.

```sh
npm ci
npm run beta:preview
```

1. 개인 PC의 `.stampy-local/beta/start.html`에서 최초 관리자 초대를 수락하고 인증 앱을 등록한다. [관리자 로그인](http://127.0.0.1:3700/admin-login) 후 [시스템·연동 상태](http://127.0.0.1:3700/admin/operations)의 **비공개 베타 초대**에서 각 가상 이메일과 회원 유형을 승인한다.
2. 별도 브라우저 프로필에서 [회원가입](http://127.0.0.1:3700/signup)에 해당 `@stampy.test` 주소와 일회용 코드를 입력한다. 위 비공개 수신함 파일을 새로고침해 각자 인증하고 [로그인](http://127.0.0.1:3700/login)한다. [브랜드 센터](http://127.0.0.1:3700/business)와 [마이페이지](http://127.0.0.1:3700/my)를 확인한다. 수신함을 공유하지 않는다.
3. 종료는 다른 터미널에서 `npm run beta:stop`을 실행한다. 위 주소는 서버를 실행한 PC에서만 열린다. 기존 3500·3600번 실습과 DB를 분리하며 GitHub Pages는 정적 데모로 유지한다.

모바일에서는 체험단의 **나의 활동**과 관리자 콘솔에서 현재 항목 옆 **전체 메뉴**를 누른다. 브랜드 센터는 **업무 메뉴**에서 이동한다. 로그인 상태나 계정 조회에 실패하면 **다시 시도**로 해당 정보만 불러올 수 있다.

로컬 인증 시험 환경을 준비한 후 `npm run test:cutover`, `npm run test:beta-safety`, `npm run test:beta`, `npm run test:ux`, `npm run check:launch`를 차례로 실행한다. 033·034에서 037로의 이관과 별도 DB 복원, 초대 승인·철회·재사용 차단을 검사한다. `npm run check:cutover`와 `npm run check:beta`는 각각 소유자 시험과 초대 전용 환경을 진단한다. 외부 설정과 승인 없이 실행하면 `BLOCKED`로 종료한다. 실제 발송·공개 회원가입·실결제는 보류한다.

[6단계 인프라·이관·복구](docs/KR_STAGE_6_REPORT.md) · [7단계 화면·전체 검사 결과](docs/KR_STAGE_7_REPORT.md) · [대표자 외부 설정과 승인 항목](docs/EXTERNAL_SETUP_REQUIRED.md)

## 국내 상용화 5단계 · 출시 준비

**로컬 실습 전용** · [5단계 재검증 270건 통과](docs/KR_STAGE_5_RECHECK.md) · [5단계 결과와 검사 방법](docs/KR_STAGE_5_REPORT.md) · [제한 가입 실습](docs/BETA_OPERATION_PLAN.md) · [장애 대응](docs/LAUNCH_RUNBOOK.md) · [출시 로드맵](docs/LAUNCH_ROADMAP.md)

`feature/kr-stage-5-launch-readiness-recheck`에서 Node.js 24와 Docker Compose v2를 준비한다. 개인 PC에서 Docker를 실행하고 저장소 루트에서 다음 명령을 사용한다.

```sh
npm ci
npm run journey:preview -- --owner --beta
```

- **최고 관리자** · [최초 관리자 안내](docs/JOURNEY_PREVIEW.md)에 따라 개인용 `.stampy-local/journey/start.html`에서 최초 비밀번호를 설정하고 인증 앱을 등록한다. [시스템·연동 상태](http://127.0.0.1:3500/admin/operations)에서 작업자, DB, 승인 대기 항목을 확인하고 **제한 가입 실습**에서 회원별 가상 이메일과 유형을 허용한다.
- **브랜드와 체험단** · 각자 다른 브라우저 프로필에서 [회원가입](http://127.0.0.1:3500/signup)을 열어 허용된 유형과 `@stampy.test` 주소를 사용한다. 개인용 수신함을 새로고침해 인증한 뒤 [브랜드 센터](http://127.0.0.1:3500/business) 또는 [마이페이지](http://127.0.0.1:3500/my)에 접속한다.
- **점검 종료** · `npm run journey:stop`을 사용한다. 일괄 중지를 연습했다면 중지 설정은 재시작해도 유지된다. 해제는 [운영 설정](http://127.0.0.1:3500/admin/settings)에서 항목별로 검토한다.

중지한 상태에서도 사용 전인 가입 허용을 철회할 수 있다. 교환만 재개하려면 운영 설정에서 **리뷰어 리워드 교환 허용**만 켜고 변경 사유를 남긴다. 가입을 포함한 나머지 중지 설정은 그대로 유지된다.

위 주소는 서비스를 실행한 PC에서만 열린다. `--beta`는 신규 가입을 제한하며 기존 회원의 접근 권한은 유지한다. 기존 실습에 `--beta`를 생략하면 일반 로컬 가입을 사용한다. 베타 실습에서는 소셜과 모의 카드 옵션을 함께 사용할 수 없다. 별도 로컬 인증 DB와 Chromium이 준비된 개발 환경에서 `npm run check:launch`로 출시 준비를 검사한다.

외부 서비스 연결과 실제 발송·결제·지급, 운영 배포 및 공개 베타는 보류한다. GitHub Pages 정적 데모와 3600번 회원 서버의 동작은 유지한다.

## 국내 상용화 4단계 · 보상 운영과 알림

[4단계 재검증](docs/KR_STAGE_4_RECHECK.md) · [교환 실습](docs/KR_STAGE_4_REPORT.md) · [계정 만들기와 첫 리뷰 승인](docs/JOURNEY_PREVIEW.md) · [거래 메일과 장애 대응](docs/TRANSACTION_NOTIFICATION_GUIDE.md) · [출시 로드맵](docs/LAUNCH_ROADMAP.md)

`feature/kr-stage-4-rewards-recheck`에서 Node.js 24와 Docker Compose v2를 준비한다. 개인 PC에서 Docker를 켠 뒤 저장소 루트에서 실행한다.

```sh
npm ci
npm run journey:preview -- --owner
```

아래 링크는 기동한 PC의 브라우저에서만 열린다. 각 역할을 별도 브라우저 프로필로 연다. 처음 접속할 때는 [최고 관리자 등록과 가입 안내](docs/JOURNEY_PREVIEW.md)를 따른다.

- **브랜드** · [브랜드 센터](http://127.0.0.1:3500/business)에서 공고 검수와 0원 주문을 거쳐 모집한다. 체험 완료와 리뷰 검수 뒤 승인 건을 확인한다.
- **체험단** · [스탬프 원장](http://127.0.0.1:3500/my/stamps)에서 리뷰 적립, 교환 차감, 환급, 보정을 확인한다. [리워드샵](http://127.0.0.1:3500/rewards)에서 신청 후 [교환 내역](http://127.0.0.1:3500/my/redemptions)에서 취소하거나 지급된 시험 쿠폰을 연다. [알림](http://127.0.0.1:3500/my/notifications?group=rewards)에서 수신 항목을 선택한다.
- **최고 관리자** · [스탬프·리워드](http://127.0.0.1:3500/admin/rewards)에서 시험 상품 등록, 입고, 교환 처리와 사용 확인을 진행한다. [시스템 및 외부 연동](http://127.0.0.1:3500/admin/operations)에서 재고 차이와 거래 메일 상태를 확인한다. 민감 작업에는 최근 10분 이내 관리자 MFA가 필요하다.

상품을 열어 둔 사이 조건이 바뀌면 **최신 상품 확인**으로 다시 검토한다. 교환 내역과 알림은 다음 목록으로 이동할 수 있다. **보상과 업적**에서 **선택한 범위 모두 읽음**을 누르면 다른 활동의 읽음 상태는 유지된다.

실제 쿠폰이나 개인정보를 넣지 않는다. 로컬 시험은 합성 쿠폰과 모의 메일 접수만 사용한다. 외부 공급처, 실제 메일·결제와 운영 배포는 보류했다. `npm run journey:stop`으로 종료한다. 기존 회원 전용 서버와 GitHub Pages 데모는 분리되어 있다.

자동 검사는 별도 로컬 인증 DB와 Chromium을 준비하고 `npm run build:production`, `npm run test:rewards`, `npm run test:notification-worker` 순으로 실행한다. [035 이관과 복원 검사](docs/KR_STAGE_4_RECHECK.md)도 참고한다.

## 국내 상용화 3단계 · 모의 결제와 구매 권리

[3단계 재검증](docs/KR_STAGE_3_RECHECK.md) · [모의 결제 실습](docs/KR_STAGE_3_REPORT.md) · [최초 관리자 등록과 사업자 검증](docs/JOURNEY_PREVIEW.md) · [출시 로드맵](docs/LAUNCH_ROADMAP.md)

`feature/kr-stage-3-payments-recheck`에서 Node.js 24, Docker Compose v2와 브라우저를 준비한다. 개인 PC에서 Docker를 켠 뒤 저장소 루트에서 실행한다.

```sh
npm ci
npm run journey:preview -- --owner --mock-card
```

- **브랜드** · [브랜드 센터](http://127.0.0.1:3500/business)에서 검수 승인된 공고의 확정 견적을 연다. 시험 상품 STARTER와 빈 쿠폰으로 주문하고 [주문 내역](http://127.0.0.1:3500/business/orders)에서 모의 결제를 진행한다. 모집 공개·예약과 환불 요청은 별도 동작이다.
- **운영자** · 인증 앱으로 [관리자 로그인](http://127.0.0.1:3500/admin-login) 후 [상품 등록](http://127.0.0.1:3500/admin/commerce), [주문·환불](http://127.0.0.1:3500/admin/orders), [매출·정산](http://127.0.0.1:3500/admin/finance)을 확인한다. 시험 정산 한 건을 입력하거나 JSON으로 누적 자료를 등록할 수 있다.
- **체험단** · 별도 프로필에서 [공고](http://127.0.0.1:3500/experiences)에 신청한 뒤 [나의 체험단](http://127.0.0.1:3500/my/experiences)에서 기록을 확인한다. 모집 중 전액 환불이 확정되면 새 신청을 막고 기존 신청은 유지한다.

위 주소는 실행한 PC에서만 열린다. 실제 카드·계좌·개인정보를 입력하지 않는다. 시험 금액은 운영 가격이 아니다. `--mock-card` 없이 시작하면 0원 주문만 새로 처리한다. 같은 3500번 실습의 회원과 주문은 보존된다. `npm run journey:stop`으로 종료한다. 3600번 회원 서버와 정적 데모는 분리되어 있다. 외부 PG 연결과 운영 배포는 보류했다.

격리된 로컬 인증 DB와 Chromium을 준비한 뒤 `npm run build:production`과 `npm run test:payments`로 자동 검사한다. 자동 검사용 DB는 수동 실습용 DB와 별도다.

## 국내 상용화 2단계 · 캠페인 운영

[2단계 재검증](docs/KR_STAGE_2_RECHECK.md) · [최초 검증](docs/KR_STAGE_2_REPORT.md) · [역할별 사용법과 실습 시각](docs/JOURNEY_PREVIEW.md) · [출시 로드맵](docs/LAUNCH_ROADMAP.md)

`feature/kr-stage-2-campaigns-recheck`에서 Node.js 24, Docker Compose v2와 Chrome 또는 Edge를 준비한다. 개인 PC에서 Docker를 켜고 저장소 루트에서 실행한다.

```sh
npm ci
npm run journey:preview -- --owner
```

1. 같은 PC에서 **운영자·브랜드·체험단** 브라우저 프로필을 분리한다. [가입](http://127.0.0.1:3500/signup)과 [로그인](http://127.0.0.1:3500/login)에는 가상 정보만 사용한다. 이메일 확인 링크와 최초 관리자 초대는 `.stampy-local/journey/start.html`을 파일로 열고 새로고침한다. 파일과 인증 정보는 공유하지 않는다.
2. [브랜드 센터](http://127.0.0.1:3500/business)에서 초안을 만들고 [관리자](http://127.0.0.1:3500/admin-login)가 인증 앱 등록 후 합성 증빙과 공고를 검토한다. 운영자가 승인한 100% 쿠폰으로 **합계 0원** 주문을 만들고 별도로 예약한다.
3. [역할별 사용법](docs/JOURNEY_PREVIEW.md)에 따라 두 번째 터미널에서 공고 시각을 바꾼다. [체험단 찾기](http://127.0.0.1:3500/experiences)에서 신청하고 [마이페이지](http://127.0.0.1:3500/my)에서 선정 결과와 리뷰 보완 알림을 확인한다. 최종 승인 뒤 스탬프·스티커와 양쪽 보고서를 비교한다.
4. `npm run journey:stop`으로 종료한다. 이어서 검수하려면 같은 폴더와 Docker 볼륨을 보존하고 시작 명령을 다시 실행한다.

자동 검사는 Chromium 실행 경로를 `STAMPY_CHROME`에 설정한 뒤 `npm run test:members`, `npm run test:campaigns` 순으로 실행한다. 검사용 DB는 매번 별도로 만든다. [추가 회귀와 검증 범위](docs/KR_STAGE_2_RECHECK.md)

이 환경은 이메일과 0원 주문을 쓰는 로컬 통합 실습이다. **3600번 회원 서버, 3500번 통합 실습, 정적 Pages 데모는 각각 별도**다. 기존 계정과 공고를 복사하지 않는다. 3600번에서는 결제·소셜을 계속 차단한다. 인터넷 가입, 실메일, 실결제와 운영 배포는 보류했다.

## 국내 상용화 1단계 · 이메일 회원 서버

[1단계 재검증과 실행 방법](docs/KR_STAGE_1_REPORT.md) · [상용화 로드맵과 검증 결과](docs/LAUNCH_ROADMAP.md) · [모드와 API](docs/SERVICE_DESIGN.md) · [2단계 Codex 요청문](docs/CODEX_NEXT_TASK.md)

1단계 `feature/kr-stage-1-members`에서 도입한 회원 서버에서는 **회원가입, 로그인, 프로필 수정, 로그아웃**을 같은 PC의 독립 브라우저에서 시험할 수 있다. Node.js 24 LTS, Docker Desktop(Linux 컨테이너, Compose v2)을 준비한다. 저장소 루트에서 최초 1회 `npm ci`를 실행한 뒤 아래처럼 시작한다. Windows PowerShell에서는 `npm` 대신 `npm.cmd`를 써도 된다.

```sh
npm ci
npm run members:start
```

1. 터미널을 열어 두고 [회원가입](http://127.0.0.1:3600/signup)에서 체험단 또는 브랜드를 선택한다. `reader@example.test`처럼 가상 주소와 새 비밀번호를 사용한다. 실제 개인정보는 입력하지 않는다.
2. 같은 브라우저에서 Ctrl+O로 저장소 안의 `.stampy-local/members/start.html` 파일을 연다. F5를 누르고 **회원 이메일 인증**을 선택한다. 가입한 이메일과 비밀번호로 확인한다. 일회용 링크는 30분 뒤 만료된다. [인증 다시 요청](http://127.0.0.1:3600/login?resend=1)도 이 파일로 전달된다. 수신함은 공유하지 않는다.
3. [로그인](http://127.0.0.1:3600/login)하고 첫 프로필을 만든다. 체험단은 [내 프로필](http://127.0.0.1:3600/my/profile), 브랜드는 [계정 설정](http://127.0.0.1:3600/account)의 **브랜드 정보 관리**에서 변경 후 저장한다.
4. 다른 브라우저 또는 새 브라우저 프로필에서 같은 계정으로 로그인해 저장값을 확인한다. 다른 회원으로도 가입해 서로 다른 값을 확인한다. 오래된 화면에서 저장이 거절되면 작성 중인 내용을 확인한 뒤 최신 정보를 다시 불러온다.
5. 두 번째 터미널에서 같은 폴더로 이동해 `npm run members:stop`을 실행한다. 다음 날 같은 폴더에서 `npm run members:start`만 실행하면 된다. 프로젝트의 `.stampy-local/members`와 Docker 볼륨을 모두 보존한다.

**범위** · 이메일 확인과 비밀번호 검증은 로컬 GoTrue, 세션과 회원 정보는 PostgreSQL을 사용한다. 메일은 비공개 파일로만 전달한다. 외부 메일 발송과 공개 배포는 별도 단계다. 호스트 주소는 항상 `127.0.0.1`을 사용한다. 다른 PC나 휴대폰에서는 이 주소로 접속할 수 없다. 기존 Pages 데모는 `npm run serve` 후 `http://127.0.0.1:8080/STAMPY/`에서 별도로 확인한다. 회원 서버와 데이터를 주고받지 않는다.

개발 검증은 Chromium 경로를 `STAMPY_CHROME`에 지정하고 `npm run test:members`로 실행한다. Windows의 기본 Chrome 설치 경로는 자동 인식한다. 자동 검사용 포트 3601·3610·25446·25986은 비워 둔다. 아래 문단은 이전 개발 단계의 실행 방법이다.

## Phase 16–17 · 소셜 가입과 모집 1건 결제 시험

[Windows 실행 방법과 외부 연결 순서](docs/PHASE_16_17.md) · [계정 연결 정책](docs/ACCOUNT_LINKING_POLICY.md)

`feature/phase-16-17-staging`에서 Node.js 24와 Docker Compose v2로 실행한다. 체험단과 브랜드는 가상 카카오·네이버 계정으로 가입할 수 있다. 승인된 공고에서 쿠폰 없이 모의 결제를 진행한 뒤 별도로 공개한다. 외부 계정 연동과 실결제는 꺼져 있다.

```sh
npm ci
npm run journey:preview -- --owner --social --mock-card
```

실행 후 같은 PC의 [회원가입](http://127.0.0.1:3500/signup)에서 시작한다. 최초 관리자 초대는 `.stampy-local/journey/start.html`에서 확인한다. 아래 이전 단계의 실행 예시는 각 당시 브랜치 기준이다.

## Phase 14.5–15.5 · 내 PC에서 가입부터 리뷰 보상까지

[Windows 설치·역할별 클릭 순서·다음 날 재실행](docs/JOURNEY_PREVIEW.md) · [검증 보고서와 회귀 명령](docs/PHASE_14_5_TO_15_5_REPORT.md)

`feature/phase-15-5-campaign-e2e`에서 Node.js 24 LTS와 Docker Compose v2를 사용한다. Docker Desktop을 먼저 켜고 저장소 루트에서 실행한다. PowerShell에서는 `npm` 대신 `npm.cmd`를 쓸 수 있다.

```sh
npm ci
npm run journey:preview -- --owner
```

- 실행 중인 **같은 PC**에서 [가입](http://127.0.0.1:3500/signup) · [로그인](http://127.0.0.1:3500/login) · [브랜드 센터](http://127.0.0.1:3500/business) · [마이페이지](http://127.0.0.1:3500/my) · [관리자 로그인](http://127.0.0.1:3500/admin-login)을 연다. 브라우저 프로필을 역할별로 분리한다. 실제 개인정보나 서류를 쓰지 않는다.
- `.stampy-local/journey/start.html`을 파일로 열고 F5로 인증 링크를 확인한다. 최초 초대에서 `owner@stampy.test` 비밀번호와 인증 앱을 직접 설정한다. 비공개 폴더와 Docker 볼륨을 보존한다.
- 브랜드가 초안을 작성하고 관리자가 사업자와 공고를 검토한다. 시험용 100% 쿠폰으로 **0원** 주문 후 별도로 공개한다. 체험단 신청부터 최종 선정·체험·리뷰·스탬프·스티커·보고서까지 같은 공고를 사용한다.
- 다른 터미널에서 `npm run journey:time`으로 한국 시각을 확인한다. `npm run journey:time -- YYYY-MM-DDTHH:mm`은 공고 시각만 고정한다. `npm run journey:time -- live`는 실제 시각으로 복귀한다. `npm run journey:stop`으로 종료 후 같은 시작 명령으로 이어간다.

**LOCAL PASS** · Linux Chromium 6개 프로필, PostgreSQL과 GoTrue 종료·재시작 및 8개 너비 확인. `npm run test:journey`와 `npm run test:journey-rules` 등 로컬 시험 집계 86건 성공, 실패·건너뜀 0건. Windows 실기기 검수는 남아 있다. 외부 가입·이메일·결제·배포는 보류했다. 공개 Pages는 정적 데모다. 아래 3400번 가입 실습은 결제가 꺼진 별도 임시 환경이다.

## Phase 14 · 이메일 회원가입과 관리자 인증

`feature/phase-14-live-auth`에서 Node.js 24, PostgreSQL, Supabase Auth와 Resend 연동 코드를 준비했다. **LOCAL PASS · 외부 가입 BLOCKED**. 기존 GitHub Pages는 정적 데모다. 인터넷 회원 서버 배포, 실제 이메일 수신, 운영 관리자 초대와 공개 가입은 완료되지 않았다. 결제와 마케팅 발송은 꺼져 있다.

[작업 결과](docs/PHASE_14_REPORT.md) · [서비스 연결과 비용](docs/LIVE_AUTH_SETUP.md) · [최고 관리자](docs/OWNER_ADMIN_SETUP.md) · [가입 시험 24개](docs/LIVE_SIGNUP_TEST_REPORT.md) · [승인표와 정책 초안](docs/AUTH_ACTIVATION_CHECKLIST.md)

### 내 PC에서 체험하기

Node.js 24와 Docker Compose v2로 이 브랜치에서 아래 명령을 실행한다. 개인 PC의 격리 실습에만 사용한다.

```sh
npm ci
npm run auth:preview -- --owner
```

1. 실행을 유지한 채 [회원가입](http://127.0.0.1:3400/signup)에서 브랜드 또는 체험단을 선택한다. 실제 개인정보와 다른 서비스의 비밀번호는 사용하지 않는다.
2. 같은 PC에서 `.stampy-local/start.html`을 직접 열고 새로고침해 인증 링크를 확인한다. 실제 이메일은 오지 않는다. 이 파일에는 일회용 링크가 있어 공유하면 안 된다.
3. [회원 로그인](http://127.0.0.1:3400/login) 후 담당자·조직 또는 닉네임을 등록한다. [계정 설정](http://127.0.0.1:3400/account)에서 상세 정보·로그인 기기·동의·탈퇴를 관리한다.
4. [로컬 관리자 설정](docs/SIGNUP_PREVIEW.md) 후 최근 MFA를 마친 최고 관리자가 가입 회원을 확인하고 정지·복구할 수 있다. 실습 DB 컨테이너가 종료되면 데이터가 사라진다.

### 개발자 검증

`npm run typecheck`, `npm run build:production`, `npm run test:infra`, `npm run check:public`을 실행한다. 실습 DB와 GoTrue 실행 후 Chromium 경로를 `STAMPY_CHROME`에 지정하고 `npm run test:auth`, `npm run test:live-auth`를 실행한다. `node --env-file=.stampy-local/auth.env scripts/live-auth-check.mjs`로 로컬 설정과 승인 상태를 확인한다. 테스트 명령 전체와 검증 범위는 시험 보고서에 있다.

외부 시험에는 STAMPY 전용 Supabase 프로젝트, Resend 발신 도메인과 승인 수신처, 별도 HTTPS 웹 서비스 및 정책 승인이 필요하다. 이전 단계 문서의 개발 시드·모의 결제·정적 빌드 절차를 회원 서버 운영에 적용하지 않는다.

## Phase 13 · 상용 전환 검수 · 2026-12-14

기준 브랜치는 `feature/phase-13-production-readiness`다. Phase 12 D안과 기존 업무 기능을 유지하고 홈데코 연결, 초기 로드 복구, 인증·증빙 복구, 거래 알림, PDF 작업자, 리워드 및 거래 환경 검증을 보강했다. **공개 가입·실결제·메일·광고·검색 활성화와 운영 배포는 보류**한다. 공개 Pages는 정적 데모다.

- [12.5 화면 회귀](docs/PHASE_12_5_REPORT.md) · [13 결과](docs/PHASE_13_REPORT.md) · [실행과 테스트 수](docs/FINAL_INDEPENDENT_QA_REPORT.md)
- [서비스 가입·비용·키](docs/EXTERNAL_SERVICES_FINAL_REGISTER.md) · [기술 전환 절차](docs/PRODUCTION_ACTIVATION_GUIDE.md) · [남은 문제](docs/FINAL_BLOCKER_REGISTER.md)
- 로컬은 Node 24, `npm ci` 후 `npm run dev:phase02`. 회원 실습은 Docker와 로컬 전용 환경에서 `npm run auth:up`, `npm run auth:start`를 사용한다. 현재 배포된 사이트에 회원 서버가 연결되지는 않는다.
- `npm run typecheck`, `npm run build:phase02`, `npm run build:production`, `npm run build:app`, `npm run check:public`. 마지막 공개 빌드는 추적된 Pages 자산을 갱신한다. Chromium 경로와 격리 DB를 준비한 뒤 `npm run test:phase12-5`, `npm run test:production-readiness` 및 [회귀 명령](docs/RELEASE_CANDIDATE_MANIFEST.md)을 사용한다.
- 도메인, 웹·작업자 호스팅 한 곳, 관리형 PostgreSQL·Auth·Storage, 이메일, PG 심사와 실상점 TEST 검증이 필요하다. 지도·소셜·광고는 초기 필수 조건에서 제외한다.

## 이전 개발 단계

**Phase 12.0 · D안 적용** · `feature/phase-12-brand-redesign`

선택된 Contemporary Graphic Atlas 디자인을 공개 페이지, 회원·리뷰어, 사업자, 운영자 화면에 적용했다. [변경 범위와 검수 화면](docs/PHASE_12_D_ROLLOUT.md)에서 데스크톱과 모바일을 비교할 수 있다. `npm run build:app`과 `npm run serve`로 정적 데모를 확인한다. 계정과 역할별 화면은 아래 회원 서버 실행 절차를 따른다. 운영 배포와 결제 활성화는 보류 상태다.

### 기반 버전

**Phase 11.5 · 출시 후보 검증** · 작업 브랜치 `feature/phase-11-5-release-candidate`. [최종 보고서](docs/PHASE_11_5_REPORT.md) · [독립 QA](docs/FINAL_INDEPENDENT_QA_REPORT.md) · [재현 목록](docs/RELEASE_CANDIDATE_MANIFEST.md) · [대표자 매뉴얼](docs/OWNER_INITIAL_SETUP_GUIDE.md)

운영 공개와 결제 활성화는 보류한다. 공개 Pages 데모와 회원 서버는 분리한다. 11.5에서는 비특권 PDF 대체 워커, 원문 서명 검증 대역, 발송 상태, 디지털 쿠폰, 정책 이력, DB 단절 복구와 공개 조회 경합을 보완했다.

- PostgreSQL, 회원과 관리자 MFA, 사업자 검수, 캠페인, 리뷰와 보상, 가격·쿠폰·주문·구매 권리와 Mock 승인·환불·대사를 유지했다. [Phase 10 검수](docs/PHASE_10_REPORT.md) · [통합 이력](docs/PHASE_08_5_REPORT.md)
- 공개 HTML, 지역·카테고리·가이드와 FAQ, 사이트맵, 예약 게시와 공유 카드, 선택 분석·UTM 및 관리자 전환 통계를 추가했다. 인증 실습의 `/admin/content`, `/admin/marketing`, `/admin/operations`에서 권한에 따라 확인한다. [검색 및 측정](docs/PHASE_11_A_REPORT.md)
- **운영 결제는 코드로 차단한다.** 운영 인증과 공개 가입, 외부 분석·광고, 검색 등록과 실제 발송은 열지 않았다. GA4·GTM·Meta Pixel·CAPI는 로컬 데이터 형식과 대역 검증까지 지원한다. 외부 키를 Git에 넣지 않는다.
- [등록 순서와 서비스별 안내](docs/FINAL_SERVICE_SETUP_GUIDE.md)에서 도메인, 웹·워커, 관리형 DB·인증·비공개 저장소, 이메일과 계약 PG를 준비한다. [환경 변수](docs/ENVIRONMENT_VARIABLES.md)와 [연동 상태](docs/INTEGRATION_STATUS.md)를 함께 확인한다.
- **상용 출시 보류**. 대체 PDF 워커는 로컬 Docker에서 통과했다. 실제 선정 호스트, 토스 최신 명세와 시험 상점 검증은 남았다. 가격·세금·환불·약관·보상 공급과 소멸 등 [사업 결정](docs/BUSINESS_DECISIONS.md), 도메인과 운영 복원, 실기기, [베타](docs/BETA_OPERATION_PLAN.md)와 [출시 승인표](docs/COMMERCIAL_ACTIVATION_CHECKLIST.md)를 검토한다. 베타, 결제 활성화와 배포는 각각 별도 승인 대상이다.

### 회원과 결제 기능 실행

Node 24, npm, Docker Compose v2가 필요하다. 아래 명령은 로컬 실습 PostgreSQL과 GoTrue를 사용한다. 실습 DB는 임시 저장소다. 기존 실습 DB가 있으면 정지·재생성 전에 필요한 자료를 보존한다.

```bash
npm ci
npm run auth:up
curl --fail --retry 15 --retry-delay 2 --retry-connrefused http://127.0.0.1:59999/health
node --env-file=.stampy-local/auth.env scripts/migrate.mjs
npm run auth:start
```

1. [로컬 회원가입](http://127.0.0.1:3400/signup)에서 가상 계정으로 시작한다. 메일은 `.stampy-local/inbox`에서 확인한다. [관리자 초대와 MFA](docs/ADMIN_AUTHENTICATION.md)는 별도 절차를 따른다.
2. 관리자는 `/admin/commerce`에서 시험 상품을 직접 등록한다. 조직 소유자는 사업자·매장 확인과 캠페인 검토 승인을 받은 후 `/business/shop`에서 견적을 확인한다.
3. `/business/orders`에서 Mock 결제 후 공개·예약을 요청한다. 운영자는 `/admin/orders`에서 환불을 검토하고 `/admin/finance`에서 시험 실적과 정산 차이를 확인한다. 실카드·실증빙을 입력하지 않는다.

### 재검증

Linux 기준으로 Chromium과 Poppler를 설치한다. 아래 순서는 인증 실습이 준비된 셸에서 실행한다. `STAMPY_CHROME`은 설치 경로에 맞춘다.

```bash
export STAMPY_CHROME=/usr/bin/chromium
npm run typecheck
npm run build:production
npm run build:phase02
npm run check:public
npm run test:infra
npm run test:auth
npm run test:release-readiness
npm run test:rc
docker build --target worker-paged -t stampy:115-paged .
npm run test:rc-pdf
node --env-file=.stampy-local/auth.env scripts/diagnose.mjs
```

일반 PostgreSQL 테스트는 회원 DB와 다른 55432 포트의 전용 DB가 필요하다. [로컬 DB 준비](docs/POSTGRESQL_MIGRATION_GUIDE.md) 후 해당 셸에서 `npm run test:pg`, `npm run test:hosted`, `npm run worker -- --once`, `npm run backup:drill`을 실행한다. [전체 회귀 명령과 결과](docs/FINAL_INDEPENDENT_QA_REPORT.md)를 참조한다. 종합 검사는 로컬 Docker의 회원 DB에 별도 임시 복원 DB를 만든다. 일반 DB 설정과 회원 실습은 다른 셸에서 진행한다. `npm run build`는 추적된 공개 데모 파일을 바꾸므로 검증할 때는 임시 복사본을 사용한다.

일반 DB 최초 시작 시 `npm run db:migrate`를 먼저 실행한다. 환경 설정과 Phase 02~08 전체 명령은 [검증 절차](docs/RELEASE_CANDIDATE_MANIFEST.md)에 있다. 기본 `npm run diagnose`는 실제 외부 서비스에 접속하지 않는다.

### 운영 준비 상태

[외부 등록 관리표](docs/EXTERNAL_SERVICES_FINAL_REGISTER.md)의 순서를 따른다. 최소 후보는 도메인, 웹·워커 한 조합, Supabase DB·Auth·Storage, Resend, 유료 모집 시 토스페이먼츠다. 선택 항목은 소셜 로그인, 지도, 사업자 자동 조회, 검색 도구, 분석·광고와 외부 오류 수집이다. 계약 전 [추가 코드와 승인 사항](docs/PRODUCTION_ACTIVATION_GAPS.md)을 확인한다. 키만으로 전환되지 않는다.

시험 결제와 운영 결제는 분리돼 있다. 실결제는 비활성이며 실제 PG 왕복 검증은 수행하지 않았다. 외부 등록 전까지 로컬 Mock과 모의 메일만 사용한다. 운영 전 관리형 PostgreSQL·인증·비공개 저장소, 메일 도메인, 토스 가맹 심사와 시험 왕복, 호스팅 및 PDF 워커 환경을 검증해야 한다. 국세청 조회·소셜 로그인·지도 등은 채택한 기능에 맞춰 별도로 등록한다.

[외부 등록 순서](docs/EXTERNAL_SERVICE_SETUP_GUIDE.md) · [연결 검증 상태](docs/INTEGRATION_STATUS.md) · [토스페이먼츠 안내](docs/TOSS_PAYMENTS_SETUP_GUIDE.md)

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

최초 설계 기준은 당시 `main`의 `2c7a0b6`입니다. 당시 브랜치 비교, 데모 기능 점검과 1차 결정은 [기본 계획](docs/MASTER_PLAN.md)에 정리했습니다.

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

방문형 체험단의 **내 주변 지도**(`/experiences?view=map`)에는 NAVER Cloud Maps Key ID와 등록된 서비스 주소가 필요합니다. GitHub Pages에서 지도 계정을 변경할 때는 Actions 저장소 변수 `NAVER_MAP_CLIENT_ID`에 브라우저용 공개 ID를 넣고 게시 전 지도·주소 검색 검사를 실행합니다. 로드 실패 시 안내와 매장 목록을 표시합니다. [네이버 지도 설정](docs/NAVER_MAPS_SETUP.md)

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
