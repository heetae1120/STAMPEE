# STAMPEE 두 도메인 배포 절차

아래 주소는 배포 목표다. GitHub에 브랜치가 있어도 Render 배포 기록, DNS, HTTPS, 실제 응답을 대조하기 전에는 반영 완료로 기록하지 않는다.

|역할|도메인|GitHub 브랜치|회원 서비스 전환 시|
|---|---|---|---|
|개발 검수|dev.stampee.co.kr|develop|독립된 시험용 DB·인증·저장소, 초대 전용|
|운영|stampee.co.kr|main|운영 전용 DB·인증·저장소, 승인한 기능만|

## 전환 전

1. Render 대시보드에서 기존 웹 및 정적 서비스의 저장소, 브랜치, 자동 배포, Docker 명령, 요금제, 도메인, 직전 성공 배포와 커밋을 기록한다. 배포는 개발 검수 후 같은 SHA를 운영에 올린다. 자동 배포가 켜진 서비스의 브랜치를 바꾸면 새 배포가 시작될 수 있다.
2. 두 호스트의 DNS와 인증서 상태를 확인한다. 기존 소유자 시험 서버와 GitHub Pages는 전환이 끝날 때까지 보존한다. 기존 회원 서버의 DB 연결이나 사용자 데이터를 정적 예시로 대체하지 않는다.
3. 신규 유료 인스턴스, 작업자, DB를 만들기 전에 사용 중인 플랜의 도메인 수, 빌드 시간, 대역폭을 확인한다. 기존 Render 서비스와 무료 정적 사이트를 우선 검토한다. API 키는 배포 작업자 전용으로 관리하고 앱 환경변수로 전달하지 않는다.

## 공개 화면만 제공하는 경우

회원 서비스가 아직 승인되지 않았을 때 쓸 수 있는 선택지다. 체험단 상품·방문 매장 예시, 달력, 연관 캠페인과 공개 후기 화면을 제공한다. 데모 신청은 각 브라우저에만 남는다. 실제 회원이나 모집 내역이 있는 서비스에는 사용하지 않는다.

- 기존 안내용 웹 서비스 사용 시 저장소 루트에서 `deploy/catalog.Dockerfile`을 선택하고 Docker 명령 재정의를 비운다. `deploy/catalog.env.example`을 참고해 해당 도메인을 APP_BASE_URL에 지정한다. Render의 RENDER_GIT_BRANCH가 위 표와 같아야 한다. 상태 확인 경로는 `/api/v1/health`이며 mode가 catalog, database가 0이어야 한다. 회원·결제·메일 자격증명을 연결하지 않는다.
- 개발용 무료 정적 사이트를 사용할 수 있으면 `deploy/dev-static.yaml`을 참고한다. Node 24에서 `npm ci --include=dev --no-audit --no-fund && npm run build:catalog`를 실행하고 `.stampy-local/catalog`만 게시한다. 정적 호스팅에는 API가 없다. 저장소 루트나 회원 서버의 dist 전체를 게시하지 않는다.
- 네이버 클라우드 Maps의 Web 서비스 URL에 두 HTTPS 주소를 등록한다. 각 서비스의 NAVER_MAP_CLIENT_ID에 기존 공개 브라우저 키 ID를 설정한다. 정적 사이트는 재빌드한다. 지도 인증 실패 시 목록이 작동하더라도 지도 검증은 미완료다.
- 기존 Pages는 `npm run build:app`과 `/STAMPEE/` 경로를 사용한다. 새 도메인 빌드는 `/`를 사용한다. Pages의 신청·찜·적립 예시는 새 도메인 또는 회원 DB로 자동 이전하지 않는다.

## 실제 회원 서비스

- 운영과 개발에 서로 다른 Supabase 프로젝트와 세션 키, 발신 허용 목록을 지정한다. 이전 소유자 전용 서비스의 도메인·콜백·인증값을 복사하지 않는다.
- 회원 웹은 루트 Dockerfile의 web 단계로 빌드한다. 개발은 `node scripts/kr9-deploy.mjs web`과 별도 작업자 검사를 사용한다. STAMPEE_DEV_RENDER_HOST에는 Render가 부여한 개발 서비스의 실제 호스트명만 지정한다. 운영은 `node scripts/kr12-start.mjs web`을 사용한다. 승인 전에는 STAMPEE_STANDBY를 임의로 해제하지 않는다.
- 배포 대상 SHA, DB 격리와 마이그레이션, 백업, 인증·메일 수신, 저장소 권한, 약관 승인, 소셜 심사와 작업자 상태를 [운영 절차](KR_STAGE_12.md)에 따라 확인한다. 기존 소유자 시험용 카카오 로그인과 메일 확인은 해당 시험 환경에만 허용된다. 결제는 꺼 둔다.

## DNS 및 배포 검증

1. 먼저 개발 서비스에 dev 서브도메인을 추가하고 DNS에서 dev의 CNAME을 Render가 지정한 호스트로 연결한다. 운영 루트는 기존 연결이 정상이라면 유지하고, 변경이 필요한 경우에만 Render가 표시하는 루트 레코드를 사용한다. 메일용 MX, SPF, DKIM, DMARC 등은 보존한다.
2. 도메인 검증과 TLS 발급이 끝나면 배포 SHA와 실제 응답을 확인한다. 공개 화면 빌드는 아래 순서로 한 호스트씩 검증한다. 두 번째 호스트는 운영 배포 후에만 검사한다.

```sh
export SITE=https://dev.stampee.co.kr
curl --fail --silent --show-error "$SITE/release.json" | node --input-type=module -e '
  import {readFileSync} from "node:fs";
  import {execFileSync} from "node:child_process";
  const release=JSON.parse(readFileSync(0,"utf8"));
  if(release.mode!=="catalog" || release.revision!==execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim()) process.exit(1);
'
BASE=/ PAGES_ORIGIN="$SITE" STAMPY_CHROME=/usr/bin/chromium node --test tests/pages-products-browser.test.mjs
```

3. **실제 회원 사이트에는 위 데모 테스트를 실행하지 않는다.** 해당 환경 전용 계정으로 로그인, 역할 분리, 신청 내역과 다른 호스트에서 세션이 공유되지 않는지 확인한다. 개발 환경의 데이터가 운영에 나타나거나 다른 서비스로 이동하면 전환을 중단한다.
4. 문제가 있으면 해당 서비스에서 직전 성공 배포와 기존 설정으로 되돌리고 변경한 DNS만 복구한다. 두 사이트 모두 확인한 후 기존 주소의 안내 또는 리디렉션을 결정한다.

## 기존 계정 경로 보존

공개 화면에서 로그인 페이지 또는 하단의 기존 회원 안내를 누르면 `/members/`가 열린다. 여기서 기존 계정 시험 서버의 브랜드 로그인과 관리자 프리미어 심사로 이동한다. 공개 화면은 시험 계정의 세션과 DB를 읽지 않는다. 기존 운영 주소의 `/members/brand`, `/members/premier`는 고정 목적지로만 이동한다. 운영 문의 메일은 빌드 시 유효한 SUPPORT_EMAIL이 있을 때만 노출한다. NAVER_MAP_CLIENT_ID가 없으면 저장소에 있던 공개 지도 ID만 형식 검증 후 사용한다.

배포 후 기존 계정 안내는 `PAGES_ORIGIN=https://stampee.co.kr STAMPY_CHROME=/usr/bin/chromium node --test tests/catalog-entry-browser.test.mjs`로 확인할 수 있다. 개발 주소에서도 동일하게 실행한다. 인증이나 데이터 제출은 진행하지 않는다.
