# STAMPEE R1 시각 리디자인

## 홈 개편 반영

[개발 미리보기 PC](r1/devscreen-1440.jpg) · [모바일](r1/devscreen-390.jpg)

공개 홈과 개발 홈이 대형 로고, 검색, 배너, 체험 방식 필터와 카드 배치를 공유한다. 기존 섬 지도와 수집 메뉴는 카드 아래에 유지한다. 서버 빌드는 현재 공개된 모집만 표시하며 권한이나 조회 오류가 있어도 데모 상품으로 대체하지 않는다. 가입 전용 안내 모드에서는 로고와 안내만 노출하고 기존 문의 창구를 유지한다.

정적 카탈로그는 기존 Git 이력과 공개 홈 커밋 `940dfed`를 사용한다. 서버 실습은 `PORT=3000 npm run dev:phase02`로 별도 실행한다. 안내 서버나 외부 시험 서버에는 Git 푸시와 별도로 배포가 필요하다.

## 최초 R1 기록

[디자인 시스템](../DESIGN.md) · [홈 PC](r1/home-1440.webp) · [홈 모바일](r1/home-390.webp) · [지도 PC](r1/explore-1440.webp) · [지도 모바일](r1/explore-390.webp)

왼쪽이 기존 화면, 오른쪽이 R1이다. 시안의 워드마크 비율, 버블검핑크와 코발트블루, 인쇄 그래픽을 원래 위치에 적용했다. 홈은 기존 2개 섬 표지와 6개 섬 지도를 유지한다.

![홈 변경 전후](r1/home-1440.webp)

## 기준과 데이터 보존

- 작업 브랜치는 `feature/stampee-r1-visual-redesign`이다. 원본은 `feature/stampee-phase-13-membership`의 `fb362487a9806f745faa2d068bd63e280700ee7a`다. `feature/stampee-staging-039`의 `251d84d`를 포함한다.
- 비교 당시 `main`의 `a62e550f3d0422519b6303d3f5be8fe6c073f55e`와 기준점에는 각각 21개, 4개의 독자 커밋이 있다. 배송 상품과 서울 매장이 있는 Pages 데모는 main 쪽에 있다. Phase 13의 일반 빌드와 저장소 루트에 있는 기존 Pages 배포물은 서로 다르다.
- 원본 두 구성을 섞어 비교하지 않도록 각각 전후 빌드를 만들었다. 기본 프리뷰는 임시 디렉터리에 main의 정적 카탈로그, 데모 조회·목록·지도·상세 표시 코드와 사진을 불러온다. 원본과 R1에 같은 차이를 적용하고 빌드 후 임시 소스를 정리한다. `--membership`은 이 단계를 생략한다. Git 브랜치 병합, 운영 데이터 이관, 추적된 Pages 갱신은 없다.
- 제품 파일 7개와 매장 이미지 7개는 main의 Git 객체 해시와 일치했다. 매장 샘플 249곳과 마이트피자의 위경도 쌍을 원본 및 R1 빌드의 JS에서 모두 확인했다. 샘플 매장은 기존과 동일하게 예시 데이터다.

## 적용 영역과 근거

|화면|변경과 검증|
|---|---|
|홈, 소개, 이용 방법, FAQ, 정책, 오류|표지, 워드마크, 검정 구분선, 흰 본문, 제목 위계와 기존 마스코트 적용. 정적 URL 전후 대조|
|보물지도, 카테고리, 체험단, 검색과 필터|분리된 섬, 검정 경로, 방위표, X, 선택 라벨, 기존 썸네일과 [목록](r1/experiences-1440.webp) 검수. 상점 위치 및 선택 동작의 JS 유지|
|로그인, 회원가입, 역할 선택, 프로필|공통 폼·포커스와 상점·카메라 역할 그림. 로컬 회원가입 및 분리 브라우저 시험|
|마이페이지, 신청·미션, [스탬프](r1/my-stamps-1440.webp), [스티커북](r1/my-stickerbook-1440.webp), 리워드|흰색 내지와 점무늬, 제본선, 잠금 실루엣, 스탬프 문양과 보물상자. 지급·교환 조건, 기록 및 모션 트리거 유지|
|[브랜드](r1/business-1440.webp), [관리자](r1/admin-1440.webp), 리뷰어|중립색 패널, 표 머리, 숫자 정렬, 선택 강조. 격리된 개발 계정의 각 메뉴와 역할별 기능 시험|
|서버 대기 화면|자체 리소스만 허용하는 보안 설정 유지. 기존 인라인 벡터 두 섬을 재조색하고 대기 화면의 구분선과 포스터를 변경|

홈의 9개 섹션은 표지 → 모집 → 주변 매장 → 이용 단계 → 분야별 체험단 → 스티커북 → 스탬프 → 리워드샵 → 마지막 안내 순서를 유지했다. 배너 위치 및 텍스트, 필터, 링크와 회원 정책을 변경하지 않았다.

## 그래픽 출처

요청한 Higgsfield 생성 도구를 이 세션에서 호출할 수 없었다. 원본 PNG 4장은 **OpenAI ImageGen**으로 제작했다. 지시서의 인쇄 기법으로 먼저 제작하고 이후 전달된 확정 이미지를 워드마크, 조판, 그래픽 배치에 반영했다. 실제 상품을 촬영한 누끼 파일과 구별되는 브랜드용 생성 도판이다. 원본은 별도 ZIP으로 전달한다.

- `islands.png`는 빵·커피, 나무·카메라, 향수·립스틱, 의자·조명, 운동화, 헤드폰을 반영한 여섯 섬이다.
- `beauty.png`, `objects.png`, `collect.png`에서 각 9종을 분리했다. 웹 파일과 기존 ID는 [도판 목록](../app/art/print/index.ts)에서 연결된다.
- 배경 알파 정리, 개체별 여백 제거, 최대 500px 또는 208px로 축소한 WebP 33개는 총 747,598바이트다. 배포본은 외부 생성 이미지 URL에 의존하지 않는다. 도장 마스크, 캐릭터, 나침반, 체크 무늬와 이동 경로는 로컬 SVG로 합성한다.
- 시각 검수 후 뷰티 섬과 스티커 묶음의 이름 충돌, 스티커의 S.P. 및 WALK 표기 누락, 도장 내부의 글자 순서, 표지 글꼴 로딩과 핑크 바탕 링크 대비를 수정했다.

![보물지도 전후](r1/explore-1440.webp)

## 로컬 실행

Node 24, npm, Git과 tar, patch, Python 3가 필요하다. 전체 Git 이력이 있는 작업 브랜치에서 실행한다. 로컬 정적 프리뷰에는 외부 지도 키를 포함하지 않는다.

```sh
npm ci
node scripts/r1-preview.mjs
python3 -m http.server 3000 --bind 127.0.0.1 --directory .stampy-local/r1-after/public
```

브라우저에서 `http://127.0.0.1:3000/STAMPY/`를 연다. 전달한 프리뷰 ZIP을 사용할 경우 압축을 푼 위치에서 마지막 명령의 `--directory`와 경로를 빼면 된다. 모집 기간에 따라 첫 화면 노출 수량이 달라진다. 실제 신청을 접수하지 않는 데모다.

Phase 13 고유 데모는 `node scripts/r1-preview.mjs --membership`으로 만들고 `.stampy-local/r1-after-membership/public`을 제공한다. 실제 서비스 빌드는 기존 `npm run build:production` 경로를 사용한다.

## 최초 디자인의 브라우저 비교

아래 동일성 비교는 원래 R1 커밋 `e7a22ca`에서 재현한다. 이후 홈은 시안에 맞춰 배치와 필터가 변경되어 기존 화면과 다르다.

```sh
export STAMPY_CHROME=/usr/bin/chromium
for mode in '' '--membership'; do
  node scripts/r1-preview.mjs --before $mode
  node scripts/r1-capture.mjs --before $mode
  node scripts/r1-preview.mjs $mode
  node scripts/r1-capture.mjs $mode
  node scripts/r1-capture.mjs --compare $mode
done
```

각 구성의 `verification/<너비>/inventory.json`에 URL, 섹션 순서, 제목, 컨트롤 문구·레이블·링크, 본문, 사진 경로, 그래픽 클래스를 기록한다. 데모 시간을 2026-12-25 00:00 UTC로 고정하고 동일한 데모 로그인과 동작 줄이기 설정을 사용한다. 화면 아래 부분도 캡처하기 위해 브라우저 검수 중에만 홈의 지연 렌더링을 해제한다. 로딩 중간 상태와 마스코트 이동이 끝나길 기다린다. `--home`은 최초 전수 검수 후 홈과 마이페이지만 다시 캡처할 때 사용한다.

|구성|390·1440에서 각각|나머지 7개 너비에서 각각|전후 일치|
|---|---:|---:|---:|
|상품·매장 데모|39|6|120/120|
|Phase 13 데모|49|6|140/140|

두 구성의 URL은 서로 중복된다. 39와 49에는 쿼리 상태와 404도 포함한다. 나머지 너비는 320, 360, 375, 430, 768, 1024, 1920이다. 검사한 화면에서 가로 넘침과 처리되지 않은 JS 예외가 없었다. 원본과 변경본의 정적 페이지 수가 각각 34개, 47개로 유지됐다.

비교 ZIP에는 각 구성의 390·1440 전 화면, 나머지 너비의 홈·지도, 그리고 개발용 서버에서 역할별 13개씩 39개 메뉴 목적지를 PC와 모바일에서 촬영한 비교 이미지가 있다. 총 282쌍이다. 압축을 풀고 index.html에서 화면을 고른다. 역할별 캡처는 별도 기능 시험과 육안 검수 자료다.

## 회귀 시험

Node 24.22.3에서 npm ci, npm run typecheck, npm run build:production, npm run build:phase02, npm run build:standby가 성공했다. 아래 집계는 같은 시험을 재실행한 횟수를 제외한 최종 결과다.

|명령 또는 시험|통과|
|---|---:|
|`npm test`|9|
|`npm run test:infra`|6|
|`npm run test:phase08`, `npm run test:phase08-browser`|2|
|`npm run test:business-browser`, `npm run test:reviewer-browser`, `npm run test:admin-browser`|3|
|`npm run test:members`|6|
|`node --test --test-concurrency=1 tests/atlas-browser.test.mjs tests/kr12-standby.test.mjs tests/phase12-5.test.mjs`|7|
|main의 `tests/pages-products-browser.test.mjs`를 로컬 상품·매장 프리뷰에 실행. 테스트 헬퍼의 상대 경로만 조정|8|
|합계|41|

실패 0건, 건너뜀 0건. 회원 시험은 임시 Docker PostgreSQL과 GoTrue를 사용했다. 별도 브라우저, 서버 재시작, 중복 수정, 브랜드 조직 격리를 포함한다. Pages 시험은 배송 7건, 방문 250곳, 상세 링크 직접 진입·새로고침, 검색·필터와 목록 복귀를 검사했다.

axe-core 4.14.1의 색 대비 규칙으로 공개 화면 10곳과 역할별 화면 7곳을 점검했다. 자동 판정된 위반 0건이다. 검정과 핑크의 대비는 9.26:1, 흰색과 코발트는 6.64:1이다. [토큰별 측정값](../DESIGN.md)을 참고한다.

## 후속 확인

- Higgsfield 원본은 미제작 상태다. 해당 도구가 연결된 세션에서 새 소스를 제작할 경우 기존 ID별 WebP와 다시 대조해야 한다.
- 네이버 지도는 대체 화면과 상세 링크를 검증했다. 실제 SDK 타일 위의 핀 조작과 실기기 Safari, 전체 접근성 인증, 모든 로그인·승인·오류 상태별 촬영은 수행하지 않았다.
- 실서비스 데이터, 외부 메일, 결제, Supabase 및 Render 설정에 변경이 없다. 기존 브랜치 병합이나 운영 배포를 수행하지 않았다.
