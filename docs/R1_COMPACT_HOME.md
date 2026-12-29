# STAMPEE 홈 레이아웃 검수

## 탐험지도 통합

[PC](r1/devscreen-1440.jpg) · [모바일](r1/devscreen-390.jpg) · [공개 사이트](https://heetae1120.github.io/STAMPEE/)

공개 홈 `9af13e7`과 R1 미리보기에서 HomeHero가 하나의 표지에 여섯 섬을 배치한다. 아래로 반복되던 지도는 제거했다. 카드의 위치와 데이터 공급 경로는 그대로다. 두 빌드의 1440·390px 첫 화면 캡처가 일치했다. Chromium에서 섬 이동, 마지막 섬에서 첫 섬으로 돌아오기, 전체 지도와 수집 팝업, 메뉴와 필터를 확인했다.

## 최초 축소 작업

기준은 R1 개발 브랜치의 `d95cb65`와 공개 정적 홈 `940dfed`다. 첨부된 텍스트 명세를 사용했다. 원본 STAMPEE-Home.html은 제공되지 않아 원본 수정안과 픽셀 대조는 하지 않았다.

## 변경 범위

- `app/components/FrontHeader.tsx`에서 기존 로고 링크를 메뉴와 같은 줄로 옮겼다. 계정과 권한별 메뉴 생성 로직은 그대로다.
- `app/styles/front.css`에서 헤더, 배너, 필터, 사진 목록의 좌우 기준선을 통일했다. PC는 최대 1320px이며 820px 이하에서는 메뉴를 두 번째 줄에 둔다. 회전한 스티커는 사진 안에 배치했다.
- `tests/atlas-browser.test.mjs`는 이전 대형 워드마크 조건을 반응형 너비와 메뉴 위치 검사로 갱신했다. `tests/compact-home-browser.test.mjs`는 공개 미리보기와 격리 API 홈에서 같은 레이아웃을 검증한다.
- `DESIGN.md`와 이 검수 기록에 새 기준을 문서화했다.

정적 미리보기의 FrontPage와 회원 서버의 ServerFront가 공통 헤더와 스타일을 사용한다. 운영 DB, API, 지도 핀, 수집 및 권한 처리 변경은 없다. 정적 미리보기 빌드 전후 products와 venues 디렉터리를 비교해 파일이 동일함을 확인했다.

## Chromium 실측

공개 정적 홈에서 스크롤 전의 CSS 픽셀을 반올림했다. 전후 사진 시작점은 브라우저 상단 기준이다. 모든 행에서 로고, 제목, 첫 사진의 왼쪽 좌표가 같고 가로 넘침과 스티커 침범이 없었다.

|화면|로고 너비|사진 시작 전 → 후|사진 높이|결과|
|---|---:|---:|---:|---|
|2048×1015|184|737 → 280|232|통과|
|1920×1080|184|691 → 280|232|통과|
|1440×900|184|518 → 280|232|통과|
|1366×768|184|493 → 280|232|통과|
|1280×720|184|468 → 280|218|통과|
|1024×768|156|412 → 280|180|통과|
|768×1024|156|368 → 305|180|통과|
|430×932|155|306 → 253|181|통과|
|390×844|140|301 → 253|164|통과|
|375×812|135|299 → 253|158|통과|
|320×720|112|293 → 253|134|통과|

1366×768에서 첫 줄 상품명 하단은 약 546px, 다음 사진 상단은 약 586px이다. 2048×1015에서 두 번째 줄 상품명은 약 853px에서 끝난다. 359·360·760·761·820·821·1101px 경계도 확인했다. 모바일 실기기 검증은 포함하지 않는다.

## 재현

Node 24, Chromium, Python 3, patch와 공개 카탈로그가 있는 Git 이력을 사용한다. 새로 복제한 경우 main 이력도 내려받는다. R1 미리보기 스크립트는 공개 카탈로그를 임시 디렉터리에서만 조립한다.

```sh
npm ci
npm run typecheck
npm run test:infra
npm run test:phase08
npm run build:production
npm run build:phase02
node scripts/r1-preview.mjs
export STAMPY_CHROME=/usr/bin/chromium
node --test tests/compact-home-browser.test.mjs
node --test --test-concurrency=2 tests/{phase08-browser,atlas-browser,reviewer-browser,admin-browser,business-browser,members-demo}.test.mjs
python3 -m http.server 3000 --bind 127.0.0.1 --directory .stampy-local/r1-after/public
```

마지막 명령으로 실행한 컴퓨터에서 `/STAMPY/` 경로로 연다. 회원 서버의 테스트는 격리된 메모리 DB를 사용한다. 공개 홈과 회원 API의 모집 데이터를 서로 옮기지 않는다.

## 결과와 한계

- R1 타입 검사 및 두 빌드 성공. 인프라 6건, Phase 08 1건, 회귀 7건, 레이아웃 2건 통과. 검색 열기와 Esc 복귀, 두 계정 링크, 필터, 신청 데이터, 상품 상세, 탐험지도, 스탬프와 역할별 메뉴를 확인했다.
- 별도 공개 홈 복사본에 공통 스타일과 헤더를 적용하고 pages-products-browser의 대형 로고 검사를 새 치수에 맞췄다. build:app, build:phase02, 타입 검사 성공. 로컬 정적 서버에서 pages-products-browser, pages-products, pages-map-config, members-demo 합계 19건 통과. 방문형 250곳과 배송형 7건을 확인했다. 네이버 SDK 실연동은 검사하지 않았으며 지도 대체 화면을 사용했다.
- 저장소 검사 합계 35건 통과, 실패 및 건너뜀 0건. 추가로 단일 HTML은 로컬 HTTP에서 390px과 1440px에서 필터, 상세, 검색, 탐험지도 이동을 확인했다. 관리형 브라우저가 file:// 직접 열기를 차단해 이 방식은 미검증이다.
- 실제 신규 가입, 메일 발송, 실결제, 운영 데이터 연결 및 배포를 진행하지 않았다. 공개 브랜치에는 변경 사항을 적용하지 않았다.
