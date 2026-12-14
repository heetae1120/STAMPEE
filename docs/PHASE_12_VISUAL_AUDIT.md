# Phase 12.0 · 기존 디자인 검수

2026-12-14 KST · [인수 커밋 f813572](https://github.com/heetae1120/STAMPY/tree/f813572117584db6840d867d28d8d6b2e10cf945) · `feature/phase-11-5-release-candidate`

## 직접 본 화면

Node 24에서 `APP_ENV=test PORT=3402 npm run dev:phase02`로 기존 서버를 실행했다. 메모리 DB와 가상 데이터로 `/STAMPY/`와 `/STAMPY/explore`를 Chromium으로 열었다. 왼쪽부터 1440×900 홈, 390×844 홈, 데스크톱 보물지도다. 상단의 개발 안내는 해당 실행 환경에서 보이는 요소다.

| 데스크톱 홈 | 모바일 홈 | 보물지도 |
| --- | --- | --- |
| [![기존 홈](assets/phase12/before-home.jpg)](assets/phase12/before-home.jpg) | [![기존 모바일](assets/phase12/before-mobile.jpg)](assets/phase12/before-mobile.jpg) | [![기존 지도](assets/phase12/before-explore.jpg)](assets/phase12/before-explore.jpg) |

## 화면별 관찰과 설계 결정

| 위치 | 직접 관찰·코드 근거 | 시안에서 검토할 변화 |
| --- | --- | --- |
| 홈 | 첫 화면 지도 안에 섬 6개와 이름·수량·이동선·캐릭터가 있고 앞에 앨범과 적립 카드가 겹친다. 축소하면 건물의 차이보다 바탕색과 캡션으로 구별하게 된다. | 원경에서는 큰 마스코트와 하나의 장면을 사용한다. 섬은 아래에서 한 번씩만 보여주고 조작할 때 지도를 펼친다. |
| 모바일 | 390px에서 소개·두 버튼·순서 설명이 세로로 쌓인다. 초기에 보이는 지도는 윗부분뿐이고 고정 하단 탭이 지도의 일부를 가린다. | 2줄 제목과 2줄 설명, 나란한 버튼, 그림, 첫 목적지 순서로 압축한다. A/B/C 전환은 상단에 둔다. 실제 앱의 하단 탭 유지 여부는 따로 검토한다. |
| 입장·스크롤 | [HomeHero](../app/components/HomeHero.tsx)의 데스크톱 GSAP 타임라인은 접지, 도보 이동, 스티커와 도장을 순서대로 재생한다. 작은 화면은 따로 처리한다. IntersectionObserver는 화면 밖에서 일시 정지한다. 스크롤 위치로 전체 타임라인을 조종하지 않는다. | 첫 그림을 바로 읽도록 하고 직접 누른 뒤에만 지도와 수집 동작을 재생한다. 동작 줄이기를 켜면 즉시 결과를 보인다. |
| 카테고리 | [TreasureMap](../app/art/TreasureMap.tsx)은 1200×800 고정 좌표다. [Island](../app/art/Island.tsx)의 공통 지형과 단순한 파스텔 지붕은 서로 닮았다. | 향수 궁전, 크루아상, 텐트, 온실, 가방, 위성 안테나를 큰 실루엣으로 쓴다. 원화와 버튼을 분리해 좁은 화면에서도 이름을 조절한다. |
| 탐색과 체험 | [Explore](../app/pages/Explore.tsx)와 [실제 지도](../app/pages/ExperienceMap.tsx)의 목적은 다르다. 섬은 카테고리이고 지도 핀은 방문 장소다. | 목적지 이름과 설명을 보고 필터된 체험단으로 이동한다. 실제 위치·재고·모집 수치와 상태는 시안에서 추정하지 않는다. |
| 적립과 수집 | [StampCard](../app/components/StampCard.tsx)는 칸을 채우고 [StickerBook](../app/components/StickerBook.tsx)은 브랜드를 모은다. 작은 축소판 두 개로는 차이를 배우기 어렵다. | 도장은 보라색 나침반, 스티커는 피치 테두리 기념품이다. 직접 찍고 붙여 보는 칸과 교환 가능 여부를 분리한다. |
| 상자와 교환 | [Deco](../app/art/Deco.tsx)의 상자는 홈페이지 팝업으로 이어진다. 무작위 보상으로 오인할 여지가 있다. | 상자를 누르면 선택 가능한 상품과 비용을 바로 보여준다. 실제 교환 버튼은 두지 않는다. |

위 평가는 시각 검수에 따른 가설이다. 인터뷰나 전환율 개선 실험은 수행하지 않았다.

## 저장소와 디자인 시스템 검토 범위

- [README](../README.md), [DESIGN](../DESIGN.md), [작업 지침](../CLAUDE.md), [브랜드](BRAND_GUIDELINES.md), [시스템](DESIGN_SYSTEM.md), [모션](MOTION_GUIDELINES.md), [Phase 08 검증](PHASE_08_REPORT.md), [당시 에셋 요청](PHASE_08_ASSET_REQUESTS.md)을 기준으로 서비스 제약을 확인했다.
- `app/art` 8개 파일의 역할은 팔레트·SVG 정의, 장식, 섬, 캐릭터, 스티커, 보물지도, 파비콘이다. 기존 캐릭터의 분홍 손잡이·노란 띠·빨간 몸·짧은 다리를 기준으로 삼았다. 기존 캐릭터·프로덕션 아이콘과 벡터 정의는 그대로 보존한다.
- `app/components` 10개 파일에서 헤더, 카드, 지도·지도 대체 화면, 히어로, 적립, 앨범, 시스템 UI의 분리를 확인했다. `app/styles` 10개 파일에서 기본 토큰, 일러스트, 홈, 페이지, 지도, 인증·준법, 검색 및 공통 상태 스타일의 경계를 확인했다.
- `app/pages` 23개 파일을 홈·탐색·위치 지도·상세, 리워드 목록·상세, 마이페이지, 브랜드·안내·FAQ·로그인, 관리·오류·스타일 가이드로 분류했다. 두 공개 경로의 시각 캡처와 기존 회귀 시험을 수행했다. 모든 회원·관리자 화면을 이번에 브라우저로 재검수한 범위는 아니다.
- 시안 전용 `design/phase12`는 별도 색과 재질, 둥근 모서리·인쇄판형 등을 비교하는 실험이다. 실제 `app`, `server`, `assets`, SEO 문서와 공개 빌드 경로를 변경하지 않는다. 기존 디자인 규칙의 일괄 변경도 승인되지 않았다.

[아트 디렉션 비교](PHASE_12_ART_DIRECTION.md) · [에셋 관리표](PHASE_12_ASSET_MANIFEST.md) · [다음 개발 순서](PHASE_12_REDESIGN_PLAN.md)
