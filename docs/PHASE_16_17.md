# 스탬피 소셜 가입과 모집 건별 결제 시험

**대상 브랜치** `feature/phase-16-17-staging` · 현재 범위는 로컬 검수와 외부 시험용 코드 준비다. 공개 사이트와 운영 결제는 그대로 둔다. 이 버전에서 회원·주문 데이터는 로컬 DB에 저장된다. 카카오·네이버 계정과 결제 승인은 가상이다.

## 1. Windows에서 실행하기

Git, Node.js 24, Docker Desktop을 설치하고 Linux 컨테이너 모드로 Docker를 켠다. 외부 서비스 키가 설정되지 않은 PowerShell에서 실행한다. 기존 작업을 덮어쓰지 않도록 새 폴더를 사용한다.

```powershell
git clone --branch feature/phase-16-17-staging --single-branch https://github.com/heetae1120/STAMPY.git STAMPY-16
Set-Location STAMPY-16
npm.cmd ci
npm.cmd run journey:preview -- --owner --social --mock-card
```

서버가 시작되면 이 창을 열어 둔다. 다음 실행부터는 같은 폴더에서 마지막 줄만 실행한다. 다른 터미널에서 같은 폴더로 이동해 `npm.cmd run journey:stop`으로 종료한다. 실습 DB와 초대 수신함은 이 PC에 남는다. 비공개 폴더 `.stampy-local`은 공유하지 않는다.

## 2. 가입 후 세 역할로 확인하기

브라우저 프로필을 역할마다 하나씩 사용한다. 실제 개인정보나 사업자 서류를 올리지 않는다.

| 역할 | 첫 화면 | 확인 순서 |
| --- | --- | --- |
| 체험단 | [회원가입](http://127.0.0.1:3500/signup) | 카카오 → 계정 01 → 체험단 → 약관 확인 → 프로필 → 마이페이지 |
| 브랜드 | [회원가입](http://127.0.0.1:3500/signup) | 네이버 → 계정 01 → 브랜드 → 약관 확인 → 담당자·브랜드 정보 → 브랜드 센터 |
| 최고 관리자 | [관리자 로그인](http://127.0.0.1:3500/admin-login) | 최초에는 프로젝트의 `.stampy-local/journey/start.html`을 파일로 열고 `owner@stampy.test` 초대에서 비밀번호와 인증 앱을 설정한다. 이후 관리자 화면에서 로그인한다. |

카카오와 네이버 모두 두 회원 유형을 지원한다. 다음 [로그인](http://127.0.0.1:3500/login)에서 같은 서비스와 같은 번호를 고르면 기존 계정이 열린다. 각 서비스에 테스트 계정 4개가 있다. 가입 취소, 다른 번호 선택, 로그아웃 후 재로그인을 함께 확인한다. 계정 내보내기와 탈퇴는 같은 소셜 계정으로 다시 확인해야 한다. 다른 번호로 확인하면 거절된다. 소셜 전용 계정은 이메일이나 비밀번호가 없으며 이메일 초대와 비밀번호 변경을 지원하지 않는다.

## 3. 브랜드 모집 1건 결제하기

1. [기존 검수 안내](JOURNEY_PREVIEW.md)의 모집 초안 작성, 사업자 검증, 모집 검토 순서를 따른다. 증빙은 `.stampy-local/journey/sample.png`로 실습한다.
2. 관리자가 [상품·쿠폰](http://127.0.0.1:3500/admin/commerce)에서 **시험 상품 3개 등록**을 한 번 누른다. 이번에는 쿠폰을 만들지 않는다.
3. 브랜드 소유자가 승인받은 공고에서 **확정 견적과 주문**을 열고 STARTER를 선택한다. 쿠폰을 비운 채 **확정 견적 확인** → 0원보다 큰 시험 금액과 조건 확인 → 동의 → **주문 만들기**를 누른다. 시험 가격은 판매 확정 가격과 무관하다.
4. [브랜드 주문](http://127.0.0.1:3500/business/orders)에서 **모의 결제 진행**을 누른다. 카드 정보를 입력하거나 실제 비용을 지불할 필요가 없다. 새로고침해도 동일한 주문과 한 건의 모집 권리만 남아야 한다.
5. **모집 공개 또는 예약**을 따로 누른다. 결제만으로 공고가 공개되지 않는다. [관리자 주문·환불](http://127.0.0.1:3500/admin/orders)에서 해당 주문을 확인한다. 모집 시작 시각 이후 체험단이 신청한다.

`--mock-card`를 빼면 기본 실습의 0원 쿠폰 제한이 복원된다. 기존 미결제 유상 주문도 승인할 수 없다. `--social`을 빼면 가상 공급자가 사라지고 소셜 전용 세션이 종료된다. 이메일 로그인은 유지된다.

## 4. 전용 도메인 없이 외부 시험 준비하기

[환경 변수 예시](../.env.staging.example)와 [Render 웹 서비스 예시](../deploy/render-staging.example.yaml)는 연동이 꺼진 상태다. 설정만 채워서는 외부 가입이나 결제가 열리지 않는다. 운영 프로젝트와 키를 공유하지 않는다.

**처음 화면만 배포하는 경우** Render의 일반 웹 서비스에서 `APP_ENV=staging`, `AUTH_PROVIDER=disabled`, `PAYMENT_PROVIDER=disabled`, `PUBLIC_SIGNUP_ENABLED=false`, `PAYMENT_ENABLED=false`를 명시하면 `APP_BASE_URL`을 비울 수 있다. 서버는 Render의 기본 호스트 이름과 HTTPS 주소가 일치할 때만 그 주소를 사용한다. 요청 헤더에서 주소를 추측하지 않는다. PR 미리보기에는 적용되지 않는다. 이 단계에서도 이관이 끝난 별도 DB와 웹 화면 조회에 필요한 최소 권한이 있어야 한다. 외부 로그인이나 결제 시험에 앞서 발급된 주소를 `APP_BASE_URL`에 명시한다.

1. 별도 Supabase 시험 프로젝트에 비공개 `stampy` 스키마를 사용한다. 마이그레이션 032까지 적용하고 TLS, 테이블 접근 제한, 직접 가입 차단, 증빙 저장소 격리와 복구를 확인한다. [기존 인증 설정](LIVE_AUTH_SETUP.md)을 참고한다. 소셜 인증은 서버가 공급자 코드를 직접 교환한다.
2. Render가 발급한 실제 HTTPS 주소를 `APP_BASE_URL`로 정한다. 아래 예시 주소를 해당 주소로 교체해 등록할 URL을 출력한다. 이 명령은 서비스를 생성하거나 네트워크에 접속하지 않는다.
3. 카카오와 네이버 개발자 앱에 각각 출력된 콜백을 등록한다. 동의 범위, 취소, 재인증, 동일 사용자 재로그인을 실제 테스트 계정으로 확인한다. 소셜 전용 가입은 초대 코드로 제한한다. 참여 코드는 세션 키, 암호화 키, 공급자 키와 별개로 생성한다. [계정 연결 정책](ACCOUNT_LINKING_POLICY.md)을 따른다.
4. Resend 시험 메일은 `onboarding@resend.dev`에서 계정 소유자 한 주소로 제한한다. 인증 메일 수신과 서명된 결과 통지를 검증한다. 공개 회원에 대한 메일 발송은 꺼 둔다.
5. 토스페이먼츠 개별 연동 시험 상점의 MID와 TEST 키를 사용한다. 상점에서 수신한 웹훅 원문으로 서명과 보안 키 해석 방식을 검증한다. 서버의 승인·조회·취소 결과 및 중복 통지, 금액 불일치, 복구를 대조한다. 웹 서버와 별도의 `node server/worker.mjs` 워커가 같은 시험 DB와 승인된 설정을 사용해야 한다. 웹 템플릿만으로 워커가 생성되지는 않는다.
6. [출시 승인 설정](../server/activation.mjs)의 스테이징 검토 기록은 현재 비어 있다. 실제 대상·시험 범위와 사전 검토 근거를 확인한 별도 변경에서 단계별로 승인한다. 필요한 비밀값은 서비스의 비밀 환경 변수에만 넣는다. 로그, Git, 채팅에 입력하지 않는다. 운영 승인과 실결제는 별도다.

```powershell
npm.cmd run staging:check -- https://your-service.onrender.com
npm.cmd run staging:check
```

두 번째 명령은 로컬 비공개 `.stampy-local/staging.env`가 있으면 함께 읽어 누락된 변수 이름과 잠긴 기능을 알려 준다. 설정·승인이 없는 현재 버전에서는 `BLOCKED`와 종료 코드 1이 정상이다. 이 검사만으로 외부 연결 성공을 판정할 수 없다.

## 5. 재검사

로컬 실습을 종료하고 별도 테스트 DB와 Chromium으로 검증한다. 브라우저를 자동으로 찾지 못하면 로컬 Chrome 실행 파일을 `STAMPY_CHROME`에 지정한다.

```powershell
npm.cmd run auth:up
npm.cmd run typecheck
npm.cmd run build:production
npm.cmd run test:phase16-17
npm.cmd run check:public
```

이번 검수는 별도 PostgreSQL, GoTrue와 Chromium에서 수행했다. 외부 공급자 응답은 모의 처리했다. Docker Compose 기동 및 Docker 기반 DB 복원, 실제 외부 로그인과 메일 수신, 토스 시험 상점의 실측 검증은 남아 있다.
