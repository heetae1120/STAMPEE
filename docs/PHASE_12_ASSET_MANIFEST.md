# STAMPY Phase 12.0 · 에셋 관리표

**생성 원본 12장, 웹 배포 형식 12장, 기존 캐릭터 참조 1장.** 각 시안의 4개 파일에서 히어로, 지도 바다, 독립 조작 가능한 6개 섬과 9개 수집·교환 그림을 제공한다. [시안별 화면](PHASE_12_ART_DIRECTION.md)에서 실제 조합을 볼 수 있다.

## 원본과 웹용 파일

생성기는 OpenAI ImageGen이다. Higgsfield 생성물이 없다. 파일명 첫 글자 a, b, c가 해당 시안이다. 수치는 바이트, 식별자는 원본 SHA-256의 앞 16자리다. 실제 프로덕션 번들에는 포함하지 않는다.

| PNG 원본 | 크기 px | PNG | WebP | SHA-256 앞부분 |
| --- | --- | ---: | ---: | --- |
| [a-hero](../design/phase12/originals/a-hero.png) | 1536 × 1024 | 2,802,273 | [360,616](../design/phase12/web/a-hero.webp) | `2a88ed0f1488cf7c` |
| [a-islands](../design/phase12/originals/a-islands.png) | 1536 × 1024 | 2,883,080 | [536,348](../design/phase12/web/a-islands.webp) | `2405d79d4c2e06b5` |
| [a-sea](../design/phase12/originals/a-sea.png) | 1536 × 1024 | 3,069,898 | [396,272](../design/phase12/web/a-sea.webp) | `3e1ce856a47dbe6b` |
| [a-souvenirs](../design/phase12/originals/a-souvenirs.png) | 1254 × 1254 | 2,560,212 | [472,460](../design/phase12/web/a-souvenirs.webp) | `561e3d9b82cc0898` |
| [b-hero](../design/phase12/originals/b-hero.png) | 1536 × 1024 | 2,623,238 | [395,534](../design/phase12/web/b-hero.webp) | `a3fc9ab88f955c0d` |
| [b-islands](../design/phase12/originals/b-islands.png) | 1536 × 1024 | 2,980,635 | [629,624](../design/phase12/web/b-islands.webp) | `8e331f360ed50152` |
| [b-sea](../design/phase12/originals/b-sea.png) | 1536 × 1024 | 2,246,497 | [269,164](../design/phase12/web/b-sea.webp) | `80fd5b39f580aff2` |
| [b-souvenirs](../design/phase12/originals/b-souvenirs.png) | 1254 × 1254 | 2,292,093 | [508,718](../design/phase12/web/b-souvenirs.webp) | `abb9bb0a00040e21` |
| [c-hero](../design/phase12/originals/c-hero.png) | 1536 × 1024 | 3,846,695 | [777,350](../design/phase12/web/c-hero.webp) | `621049d04c6b9c21` |
| [c-islands](../design/phase12/originals/c-islands.png) | 1536 × 1024 | 3,399,305 | [770,296](../design/phase12/web/c-islands.webp) | `499a8b38b1cf8830` |
| [c-sea](../design/phase12/originals/c-sea.png) | 1536 × 1024 | 3,338,620 | [562,106](../design/phase12/web/c-sea.webp) | `1b151ba02ab4895b` |
| [c-souvenirs](../design/phase12/originals/c-souvenirs.png) | 1254 × 1254 | 3,012,846 | [672,312](../design/phase12/web/c-souvenirs.webp) | `f25b8ed0ee0e3871` |
| 합계 | 12장씩 | 35,055,392 | 6,350,800 | |

## 레이어와 인터랙션

| 파일 | 사용 위치 | 분리·선택 방법 |
| --- | --- | --- |
| hero | 홈 첫 장면과 스탬피 | 시안별 단일 원화. 캐릭터와 배경이 합성된 장면이다. 그림 버튼은 지도를 연다. 머리말·꼬리말과 적립 동작에는 기존 [Mascot](../app/art/Mascot.tsx)을 독립 사용 |
| sea | 접힌 지도를 펼친 뒤의 바다, 항로, 나침반 | 글자와 터치 영역을 넣지 않은 지도 바탕. 6개 섬 버튼과 보물상자를 그 위에 배치 |
| islands | 히어로 아래 목적지, 지도와 선택한 섬 | 투명 3 × 2 시트, 한 칸은 512px 정사각형. 모바일에서는 버튼·캡션과 위치를 재배치 |
| souvenirs | 수집 앨범, 스탬프 카드, 상자와 교환 목록 | 투명 3 × 3 시트. 동일 간격으로 자르면 책과 도장이 잘려서 실루엣별 사각 좌표를 기록 |

원본에서 분리해 그리는 기준은 [frames.js](../design/phase12/frames.js)의 `[왼쪽, 위, 폭, 높이]`다. 투명 여백을 포함한다. [Piece](../design/phase12/preview.jsx)는 CSS 좌표와 비율을 계산한다. 각 영역은 별개로 표시·교체·선택할 수 있다. 시트의 그림이 각각 별도 PNG인 것은 아니다.

| 번호 | 섬 · islands | 핵심 건축물 | 수집 스티커 · souvenirs |
| --- | --- | --- | --- |
| 0 | 뷰티의 섬 | 꽃과 향수 궁전 | 장미 향수 |
| 1 | 맛있는 마을 | 크루아상 베이커리 | 카페 한 접시 |
| 2 | 라이프스타일 숲 | 오두막과 야영지 | 노란 텐트 |
| 3 | 홈데코 정원 | 유리 온실 | 몬스테라 |
| 4 | 패션 거리 | 핸드백 부티크 | 핑크 백 |
| 5 | 테크 항구 | 위성 안테나와 등대 | 파란 카메라 |
| 6 | | | 교환용 보라 나침반 도장 |
| 7 | | | 펼친 스티커북 |
| 8 | | | 열린 보물상자 |

## 출처와 교체

- [마스코트 참조 파일](../design/phase12/originals/mascot-reference.png)은 기존 SVG의 깃발 포즈를 렌더링한 것이다. 신규 생성 수에서 제외했다.
- [atlas.js](../design/phase12/atlas.js)의 사진 7장은 저장소의 `assets/hero-03/{cafe,skincare,food}.jpg`와 `assets/review-tree/review-{12,16,17,20}.webp`다. 시안용 가상 체험에만 대응시켰다. 실제 매장·상품과 관련 있거나 라이선스가 상용으로 확정된 사진으로 간주하지 않는다. 실제 입점 사진은 변경하지 않았다.
- 글자는 HTML이고 글꼴은 기존 Pretendard와 Fredoka, C의 영문 장식은 시스템 세리프다. 조작 아이콘과 기존 마스코트만 벡터다.
- [생성 지시문](PHASE_12_HIGGSFIELD_PROMPTS.md)과 참고 파일을 함께 보관한다. WebP는 원본 크기 유지, ImageMagick `convert "$source" -quality 90 "$target"`로 인코딩했다. 새 버전은 원본 보존 후 별도 이름으로 추가하고 좌표·테두리·캡션·클릭 영역을 재검사한다.
- 공개 전에는 생성 서비스 이용 조건, 상표·유사성, 사진 사용 허가, 폰트 고지 및 작은 화면 가독성을 다시 검토한다. 실제 출시용이라면 1개 방향만 로딩하고 기기별 해상도와 캐시를 설계한다.
