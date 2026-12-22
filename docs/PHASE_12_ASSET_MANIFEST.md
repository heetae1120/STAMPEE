# Phase 12.0 · 원본과 사용 위치

D안에서 서비스와 공유하는 도안은 [app/art](../app/art/)에 있다. 시안 전용 파일은 [design/phase12](../design/phase12/)에 있다. 그림은 브라우저에서 개별적으로 배치할 수 있는 벡터 원본이다. 서비스는 시안 폴더를 가져오지 않는다. [D안 적용 화면](PHASE_12_D_ROLLOUT.md)에서 배치를 확인할 수 있다.

| 원본 | 형태와 사용 위치 |
| --- | --- |
| [Atlas.tsx](../app/art/Atlas.tsx) | D의 둥근 분홍 찻잔 마을과 굽은 라임색 숲길. 직선 차양, 점과 격자, 제한된 검정 면을 사용한다. |
| [Island.tsx](../app/art/Island.tsx) · [TreasureMap.tsx](../app/art/TreasureMap.tsx) | 서비스의 여섯 지형과 지명, 선택 경로, 모바일 항로. 추가한 네 지형은 향수병, 온실, 가방, 안테나를 중심으로 그렸다. |
| [Deco.tsx](../app/art/Deco.tsx) · [Sticker.tsx](../app/art/Sticker.tsx) | 서비스의 직사각형 인장, 보물상자와 별·나침반·메달 스티커. 기존 도감 식별자를 유지한다. |
| [Field.jsx](../design/phase12/press/Field.jsx) | E의 완만한 카페 해안과 능선이 꺾이는 산장. 두 개의 별도 해안선에 등고선과 사선을 입힌다. |
| [Parade.jsx](../design/phase12/press/Parade.jsx) | F의 넓은 찻잔 지붕과 다리 긴 나무. 불균일한 외곽선을 살린다. |
| [Map.jsx](../design/phase12/Map.jsx) | 방향별 지도 3장. 지형, 경로, 모바일 경로, 방위표, 번호, 지명과 범례를 분리했다. 각 지도의 01과 02만 독립 일러스트다. |
| [Print.jsx](../design/phase12/press/Print.jsx) | 잉크판 3개와 스티커 원본 9개. 크기와 각도는 CSS에서 정한다. |
| [proof.png](../design/phase12/press/proof.png) · [atlas-ink.webp](../app/art/atlas-ink.webp) | 1254×1254 흑백 질감 원본과 웹용 변환본. 생성 범위와 출처는 [제작 기록](PHASE_12_HIGGSFIELD_PROMPTS.md)에 적었다. |
| [preview.jsx](../design/phase12/preview.jsx) · [preview.css](../design/phase12/preview.css) | 표지 3종, 클럽 승차권과 산책권, 산책길, 수집첩과 반응형 조판. 한국어 문구를 HTML로 유지한다. |
| [Mascot.tsx](../app/art/Mascot.tsx) | 기존 빨간 도장 캐릭터의 idle, flag, walk 포즈. 서비스 원본을 수정하지 않았다. |
| [cafe.jpg](../assets/hero-03/cafe.jpg) | 기존 저장소 사진을 E 표지에 배치했다. 새 매장의 실제 모집을 의미하지 않는다. 외부 인쇄물이나 광고에 재사용할 때는 원 출처와 허가 범위를 재확인한다. |

## 인쇄 도안

| 안 | 종이 · 본문 · 강조색 | 도장 | 세 가지 스티커 도안 |
| --- | --- | --- | --- |
| [D](assets/phase12/d-proof.jpg) | `#F9F8EE` · `#111510` · `#1E41D6` | 화살표와 세로 일련번호가 있는 직사각형 | 교차로, 산책 화살표, 타원 문장 |
| [E](assets/phase12/e-proof.jpg) | `#F5F0E0` · `#213C31` · `#993C22` | 적갈색 타원 소인 | 숲 우표, 동네 카페, 소나무 방패 |
| [F](assets/phase12/f-proof.jpg) | `#FFE25C` · `#181821` · `#253DAC` | 표정이 있는 꽃 모양 인장 | 걷는 컵, 해바라기, 산책새 |

## 활자와 라이선스

서비스에는 [전용 WOFF2와 OFL 고지](../app/art/fonts/)를 포함한다. Gasoek One과 Archivo Black만 추가하고 비교 시안 E·F용 글꼴은 서비스에서 불러오지 않는다.

[기존 Pretendard Variable](../assets/fonts/LICENSE-Pretendard.txt)을 본문에 사용한다. 새 활자는 Google Fonts의 SIL OFL 1.1 파일을 내려받아 `pyftsubset`으로 WOFF에 필요한 글리프를 담았다. 원본의 라이선스와 저작권 문구를 [폰트 폴더](../design/phase12/fonts/)와 단일 HTML에 포함했다. 제목이나 수집품의 글자를 추가할 때는 글리프 범위도 확인한다.

- [Gasoek One Regular](https://github.com/google/fonts/tree/main/ofl/gasoekone) · D 제목 · `gasoekone.woff`
- [Gowun Batang Bold](https://github.com/google/fonts/tree/main/ofl/gowunbatang) · E 제목과 조판 · `gowunbatang.woff`
- [Archivo Black Regular](https://github.com/google/fonts/tree/main/ofl/archivoblack) · D와 F 상호, 번호 · `archivoblack.woff`
- [DM Serif Display Italic](https://github.com/google/fonts/tree/main/ofl/dmserifdisplay) · E 상호와 승차권 · `dmserifdisplay.woff`

[캡처 폴더](assets/phase12/)에는 이번 검수 21장과 서비스 기준 화면 3장이 있다. 빌드 결과는 `.stampy-local/phase12-reset/`에만 기록한다.
