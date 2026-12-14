# STAMPY · 취향을 따라 동네 한 바퀴

> 아래는 비교 시안 제작 당시의 기록이다. 이후 사용자가 D를 선택해 서비스 전반에 적용했다. [D안 적용 기록](PHASE_12_D_ROLLOUT.md)

2026-12-14 · Phase 12.0 · 디자인 검토용

**첫 선택으로 D를 제안한다.** 방문할 곳을 고르는 행위와 표지의 그림이 같은 자리에 있다. 선명한 번호와 방향 표식은 스티커 한 장의 크기까지 줄여도 남는다. E에서는 여행을 기록하는 손맛이, F에서는 동네를 걷는 동작이 가장 잘 드러난다. 세 안 모두 승인 전이다.

## 비교 방법

단일 파일 `STAMPY-DEF.html`을 브라우저에서 열거나 아래 명령으로 실행한다. 처음 설치할 때는 저장소 루트에서 Node 24와 `npm ci`를 사용한다.

```sh
node design/phase12/build.mjs --offline
node design/phase12/serve.mjs
```

[표지 D](http://127.0.0.1:3012/#d/home) · [표지 E](http://127.0.0.1:3012/#e/home) · [표지 F](http://127.0.0.1:3012/#f/home)

1. 상단 D, E, F로 같은 내용을 바꿔 본다. 문구, 장소, 수집 수량과 메뉴를 고정했다.
2. 표지에서 카페나 숲을 누른다. 보물지도에서 경로 위의 이름과 범례가 같이 바뀐다. 여섯 지역 중 이번 호에 그림과 이야기를 실은 곳은 01 맛있는 마을과 02 라이프스타일 숲이다.
3. 수집첩에서 도장을 찍고 스티커를 눌러 붙인다. 시안을 바꾸면 선택한 지역과 붙인 위치가 유지된다. 새로고침하면 초기 상태로 돌아간다. 실제 스탬프는 교환용이고 스티커는 계속 보관하는 기념품이다.

## D · Contemporary Graphic Atlas

[![D 안내서 표지](assets/phase12/d-home-1440.jpg)](assets/phase12/d-home-1440.jpg)

두꺼운 한글 제목 끝의 파란 마침표에서 오른쪽 지도로 시선을 옮긴다. 지도에 있는 둥근 찻잔과 뾰족한 텐트는 바깥 윤곽부터 다르다. 쉼표처럼 구부러진 숲길은 수집첩에서 방향 스티커가 된다. 펼친 지도에서는 색인을 오른쪽으로 보내 지도를 먼저 읽게 한다.

- **강점**　일러스트와 지역 선택 버튼이 하나다. 한글, 길, 번호가 큰 화면과 작은 화면에서 같은 순서로 읽힌다.
- **주의점**　굵은 Gasoek One은 긴 지역명이나 모집 조건에 쓰기 어렵다. 실제로도 제목과 본문 서체를 분리했다.

## E · Analog Collectors Club

[![E 수집부 표지](assets/phase12/e-home-1440.jpg)](assets/phase12/e-home-1440.jpg)

호수와 이중 괘선으로 여행 수집부의 표지를 만든다. 책상 위 사진을 누르면 카페로, 뒤의 산책권을 누르면 숲으로 간다. 지면 왼쪽에서 지명을 찾고 오른쪽의 접지 지도를 읽는다. 도장의 이중 타원과 숲 우표의 점선에는 서로 다른 크기의 잉크 틈을 남겼다.

- **강점**　기존 매장 이미지와 기념품이 한 화면에 있어 방문과 기록의 관계가 자연스럽다. 수집첩의 소인과 우표가 가장 잘 어울린다.
- **주의점**　사진의 품질과 밝기에 민감하다. 뒷장 산책권의 클릭 영역이 좁아 아래에도 두 지역의 목차를 두었다.

## F · Modern Illustrated World

[![F 가로 산책길](assets/phase12/f-home-1440.jpg)](assets/phase12/f-home-1440.jpg)

제목과 설명을 길 양쪽에 나눴다. 컵이 지붕을 대신하고 나무가 발을 뻗는다. 경사진 상호와 산책길의 굴곡은 동작을 멈춰도 걸음이 이어져 보이게 한다. 지도에서는 위쪽의 활자 띠와 아래쪽의 파노라마로 나눈다.

- **강점**　건물 한 채와 나무 한 그루가 각각 인물 역할을 한다. 스티커를 떼어 놓아도 표지의 장면을 떠올릴 수 있다.
- **주의점**　얼굴 있는 식물과 큰 노란 면은 연령대에 따라 어린 인상을 줄 수 있다. 성인 사용자 반응은 아직 확인하지 않았다.

## 같은 크기로 본 세 표지

| D | E | F |
| --- | --- | --- |
| [![D 모바일](assets/phase12/d-home-390.jpg)](assets/phase12/d-home-390.jpg) | [![E 모바일](assets/phase12/e-home-390.jpg)](assets/phase12/e-home-390.jpg) | [![F 모바일](assets/phase12/f-home-390.jpg)](assets/phase12/f-home-390.jpg) |

데스크톱은 1440×900, 모바일 표지는 390×844다. 모바일 지도와 수집첩은 세로로 긴 페이지 전체를 캡처했다.

| 화면 | D | E | F |
| --- | --- | --- | --- |
| 보물지도 | [큰 화면](assets/phase12/d-map-1440.jpg) · [모바일](assets/phase12/d-map-390.jpg) | [큰 화면](assets/phase12/e-map-1440.jpg) · [모바일](assets/phase12/e-map-390.jpg) | [큰 화면](assets/phase12/f-map-1440.jpg) · [모바일](assets/phase12/f-map-390.jpg) |
| 수집첩 | [큰 화면](assets/phase12/d-book-1440.jpg) · [모바일](assets/phase12/d-book-390.jpg) | [큰 화면](assets/phase12/e-book-1440.jpg) · [모바일](assets/phase12/e-book-390.jpg) | [큰 화면](assets/phase12/f-book-1440.jpg) · [모바일](assets/phase12/f-book-390.jpg) |
| 도장과 세 장의 스티커 | [교차로와 화살표](assets/phase12/d-proof.jpg) | [여행 소인과 우표](assets/phase12/e-proof.jpg) | [걷는 컵과 산책새](assets/phase12/f-proof.jpg) |

[조사와 자체 검수](PHASE_12_VISUAL_AUDIT.md) · [원본 목록](PHASE_12_ASSET_MANIFEST.md) · [도구 사용 기록](PHASE_12_HIGGSFIELD_PROMPTS.md) · [검증과 후속 계획](PHASE_12_REDESIGN_PLAN.md)
