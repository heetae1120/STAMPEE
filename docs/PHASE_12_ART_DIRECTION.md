# STAMPY · Phase 12.0 아트 디렉션

**추천은 A · Premium Paper Adventure**다. 접힌 지도를 펼치고 종이 앨범에 기념품을 붙이는 동작이 하나의 재료로 이어진다. 기존 보라색 재화와 빨간 스탬피를 알아볼 수 있고 신규 브랜드 사진이 늘어도 종이와 인쇄가 배경 역할을 해준다. 확정과 전체 적용은 승인 이후다.

[기존 화면 분석](PHASE_12_VISUAL_AUDIT.md) · [원본 목록](PHASE_12_ASSET_MANIFEST.md) · [실제 프롬프트와 도구 제한](PHASE_12_HIGGSFIELD_PROMPTS.md) · [검증과 다음 개발](PHASE_12_REDESIGN_PLAN.md)

## 로컬에서 비교하기

저장소 루트, Node 24에서 실행한다. 처음 클론한 경우 `npm ci`로 기존 의존성을 설치한다. 추가 패키지와 DB는 필요 없다.

```bash
node design/phase12/build.mjs --offline
node design/phase12/serve.mjs
```

- 실행한 컴퓨터에서 [A](http://127.0.0.1:3012/?style=a) · [B](http://127.0.0.1:3012/?style=b) · [C](http://127.0.0.1:3012/?style=c)를 연다. 개발 서버는 루프백 주소만 사용한다. 원격 운영 주소는 없다.
- [단독 HTML](http://127.0.0.1:3012/STAMPY-12.html)은 `.stampy-local/phase12/STAMPY-12.html`이다. 폰트와 원화를 파일 안에 포함하므로 약 11.9MB다. HTTP로 제공한 파일의 추가 리소스 요청 0건을 확인했다. 이 환경의 브라우저 정책에서 `file://`는 막혔다.
- 상단 A/B/C 전환은 같은 섬·스탬프·스티커 상태를 유지한다. 가상 체험단을 저장하거나 적립해도 서버·브라우저 저장소에 기록하지 않는다. 새로고침하면 초기 예시로 돌아간다.
- 첫 그림이나 지도 버튼을 눌러 지도 펼치기 → 섬 선택 → 체험단 보기 → 상품 사진 상세 → 스티커북의 빈 칸 누르기 → 도장 찍기 → 보물상자에서 리워드 확인 순으로 비교한다. 도장은 6칸을 채우면 비울 수 있다. 스티커는 다시 누르면 뗄 수 있다.
- 모바일 가로폭에서는 오른쪽 메뉴에 내비게이션을 넣고 A/B/C 전환을 유지한다. Tab·Enter·Esc와 동작 줄이기를 지원한다. 모든 상품·지역·적립·교환은 예시다.

## 차이를 판단하는 기준

| | A · 종이 모험 | B · 미니어처 섬 | C · 보물 지도첩 |
| --- | --- | --- | --- |
| 첫 장면 | 종이가 솟아 산과 항구가 되고 스탬피가 깃발을 든다 | 부두와 수상 비행기를 왼쪽에 크게 놓고 여행자 시선을 오른쪽으로 이끈다 | 석양의 돛단배와 해안선을 오래된 여행 포스터로 펼친다 |
| 물성과 광원 | 왼쪽 위에서 비친 종이 단면과 짧은 그림자 | 사선 시점의 레진·도자기, 반사광과 투명 바다 | 잉크판 분리, 망점, 선각과 종이결 |
| 색과 활자 | 크림·보라·버터. 굵은 산세리프와 종이 밑줄 | 파우더 블루와 네이비. 둥근 목적지 표식 | 짙은 청록·황토·오렌지. 세리프 영문과 편집선 |
| 탐색 동작 | 양옆 종이가 열리고 지도 위 섬이 나타난다 | 앞뒤 버튼으로 진열된 섬을 하나씩 돌려 본다 | 번호 순서와 무관하게 선택한 기항지를 방문 순으로 기록한다 |
| 수집 | 나침반 인쇄 자국과 오려 붙인 기념품 | 도톰한 봉인과 유광 피규어풍 기념품 | 거친 잉크 도장과 여행지 판화 스티커 |
| 장점 | 소개에서 적립·교환까지 비유가 일관되고 읽기 쉽다 | 섬마다 공간과 건축물이 잘 구별되고 수집 욕구를 자극한다 | 출판물다운 개성이 뚜렷하고 지역 특집의 편집에 유리하다 |
| 단점 | 지도를 너무 많이 겹치면 정작 체험 사진에 집중하기 어렵다 | 작은 화면에서 세부 묘사가 묻히고 신규 품목마다 재질을 맞추기 어렵다 | 무늬가 복잡하고 같은 해상도에서 히어로 파일이 가장 크다 |

브랜드 전체에는 A를 추천한다. B를 택하면 지도 선택 동작과 섬별 차이를 우선 시험하고 C를 택하면 시각 밀도와 작은 글자 판독성을 먼저 확인한다. 한 화면에 세 가지 기법을 섞지 않는다. 위 평가는 제작·검수 판단이며 실제 사용성 조사나 전환 실험 결과는 아니다.

## Chromium 화면 기록

### A · Premium Paper Adventure

[![A 데스크톱 첫 화면](assets/phase12/a-desktop.jpg)](assets/phase12/a-desktop.jpg)

[모바일 홈](assets/phase12/a-mobile.jpg) · [펼친 지도](assets/phase12/a-map.jpg) · [모바일 지도](assets/phase12/a-map-mobile.jpg) · [체험단](assets/phase12/a-campaigns.jpg) · [수집](assets/phase12/a-journal.jpg) · [모바일 적립](assets/phase12/a-journal-mobile.jpg) · [모바일 앨범](assets/phase12/a-stickers-mobile.jpg) · [리워드샵](assets/phase12/a-shop.jpg)

### B · Collectible Miniature World

[![B 데스크톱 첫 화면](assets/phase12/b-desktop.jpg)](assets/phase12/b-desktop.jpg)

[모바일 홈](assets/phase12/b-mobile.jpg) · [펼친 지도](assets/phase12/b-map.jpg) · [모바일 지도](assets/phase12/b-map-mobile.jpg) · [체험단](assets/phase12/b-campaigns.jpg) · [수집](assets/phase12/b-journal.jpg) · [모바일 적립](assets/phase12/b-journal-mobile.jpg) · [모바일 앨범](assets/phase12/b-stickers-mobile.jpg) · [리워드샵](assets/phase12/b-shop.jpg)

### C · Illustrated Treasure Atlas

[![C 데스크톱 첫 화면](assets/phase12/c-desktop.jpg)](assets/phase12/c-desktop.jpg)

[모바일 홈](assets/phase12/c-mobile.jpg) · [펼친 지도](assets/phase12/c-map.jpg) · [모바일 지도](assets/phase12/c-map-mobile.jpg) · [체험단](assets/phase12/c-campaigns.jpg) · [수집](assets/phase12/c-journal.jpg) · [모바일 적립](assets/phase12/c-journal-mobile.jpg) · [모바일 앨범](assets/phase12/c-stickers-mobile.jpg) · [리워드샵](assets/phase12/c-shop.jpg)

## 제작 경계

Astra 6.3 및 Higgsfield 연결이 제공되지 않았고 웹 요청도 403으로 차단됐다. 기존 스탬피를 바탕으로 OpenAI ImageGen을 사용했다. 히어로·바다·섬·수집품의 미디어를 생성하고 브라우저에서 개별 DOM으로 조합했다. B의 3D는 렌더 이미지의 질감이며 회전 가능한 3D 모델은 포함하지 않는다. 기존 서비스에는 새 레이아웃과 데이터가 반영되지 않았다.
