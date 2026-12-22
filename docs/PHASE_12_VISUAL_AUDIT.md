# Phase 12.0 · 표지와 지도 검수

## 어떤 화면을 바꿀 것인가

Phase 11.5 `f813572`에서 확보한 [홈](assets/phase12/before-home.jpg) · [모바일](assets/phase12/before-mobile.jpg) · [보물지도](assets/phase12/before-explore.jpg)를 다시 대조했다. 이 세 장은 이전 검수 기록이다. 사용자가 폐기한 A/B/C의 그림과 시안 화면은 새 프리뷰에서 제외했다.

- [기존 홈](../app/components/HomeHero.tsx)에는 지명 여섯 개, 수량, 이동선, 캐릭터, 앨범과 적립 칸이 작은 면에 겹친다. 390px에서는 소개와 버튼 두 개, 순서를 지나야 지도가 보이고 고정 탭이 지도의 아래를 가린다. 새 표지에서는 설명을 두 줄로 줄이고 지도 열기 한 가지를 주된 행동으로 정했다.
- [공통 섬](../app/art/Island.tsx)과 [보물지도](../app/art/TreasureMap.tsx)는 멀리서 보면 지형보다 지붕의 색과 글자에 의존하게 된다. 대표 장소 두 곳에 서로 다른 실루엣을 부여했다. 네 지역은 범례와 경유지로 유지했다. 실제 영업 중인 매장의 위치를 나타내는 [지도](../app/pages/ExperienceMap.tsx)와 구분한다.
- 기존의 도장과 스티커는 작게 겹쳐 있어 어느 쪽을 쓰고 어느 쪽을 간직하는지 알기 어렵다. 수집첩을 펼쳐 교환용과 소장용을 따로 읽게 했다. 기존 서비스의 적립 조건과 원장은 유지된다.

## 제작 전에 살핀 작업

아래 링크는 작업자가 공개한 실제 이미지와 자료다. 화면이나 굿즈에서 관찰한 원칙만 가져왔다. 원작은 저장소와 프리뷰에 포함하지 않았다.

| 작업 | 확인한 세부와 적용 |
| --- | --- |
| [RubyKaigi Okinawa 2024](https://github.com/ruby-no-kai/rubykaigi-static/blob/master/2024/images/ogp-2e830974.png) · [기념 티셔츠](https://github.com/ruby-no-kai/rubykaigi-static/blob/master/2025/images/goodies/shop-884cc741.webp) | 왼쪽의 검정 활자와 오른쪽의 관문이 멀리서도 구분된다. D 표지의 문장과 지도를 서로 다른 면에 인쇄하듯 놓았다. |
| [RubyKaigi 2025](https://github.com/ruby-no-kai/rubykaigi-static/blob/master/2025/images/ogp.jpg) · [디자인 크레딧](https://github.com/ruby-no-kai/rubykaigi-static/blob/master/2025/about/index.html) | Marie Iguchi와 Taeyeon Kim이 참여한 행사 디자인에서 붉은 천의 틈과 둥근 문양이 장소를 요약한다. E의 승차권은 양 끝의 반원과 절취선으로 용도를 알린다. |
| [Helsinki의 koro](https://github.com/City-of-Helsinki/helsinki-design-system/tree/development/site/static/images/foundation/visual-assets/wave-motifs) | 파도와 톱니의 윤곽으로 색면을 나눈다. F에서 화면을 가르는 언덕은 두 장소 사이를 잇는 실제 길이다. |
| [Hundred Rabbits 항해도](https://github.com/hundredrabbits/100r.co/tree/main/media/content/maps) | `northbc_2024_sm.jpg`와 `2025.jpg`의 어두운 해안선, 왕복 경로와 범례를 대조했다. 지명은 눌러 읽을 수 있도록 선 위에 여백을 냈다. |
| [Hundred Rabbits의 독립 출판과 스티커](https://github.com/hundredrabbits/100r.co/tree/main/media/content/projects) | `flagstickers_02.jpg`의 일정한 규격, `rabbitstickers_01.jpg`의 외곽선, `busy_doing_nothing_paperback2.jpg`의 활자와 스케치 간격을 살폈다. E는 우표와 소인을 나누고 F는 외곽선을 기준으로 도안을 자른다. |
| [Stamen Watercolor](https://github.com/stamen/watercolor/tree/main/assets/textures/watercolor) · [p5.riso](https://github.com/antiboredom/p5.riso/tree/master/docs/assets) | `blue_18.jpg`의 종이 얼룩과 `layers.png`, `halftone.png`의 판 겹침을 관찰했다. 도장의 잉크 틈과 섬의 해칭을 분리했다. 화면 본문에는 질감을 입히지 않았다. |
| [Velvetyne의 Trickster](https://github.com/velvetyne/Trickster/blob/master/documentation/spacecenter.png) · [The League of Moveable Type의 League Gothic](https://github.com/theleagueof/league-gothic/tree/master/images) | 쐐기 모양의 여백과 좁은 대문자의 리듬을 비교했다. D의 한글 제목은 무거운 획과 넉넉한 행간을 묶고 F의 상호에서만 글자별 기울기를 달리했다. |

Behance, Pinterest, Are.na와 일부 스튜디오·미술관 사이트는 이 환경에서 프록시가 접근을 거부했다. 독립 문구 브랜드의 전체 매뉴얼, 뮤지엄 매장 진열, 실물 여행 소인 수집품, 유럽 일러스트레이터의 개별 포트폴리오까지 확인한 범위는 아니다. 위의 공개 원자료에서 확인할 수 있는 부분만 적용했다.

## 자체 검수

| 기준 | 관찰한 결과와 남은 판단 |
| --- | --- |
| 포트폴리오에서 설명할 수 있는가 | D는 지도를 직접 펼치는 표지, E는 기록물이 겹친 책상, F는 길 양편의 인물로 구성했다. 같은 문구를 놓고 편집 방식의 차이를 비교할 수 있다. |
| 로고를 가려도 식별되는가 | 빨간 손잡이, 두 발, 지도 속 깃발은 세 안에 남는다. 로고를 가린 일반인 인지도 검사는 진행하지 않았다. |
| 생성 도구의 기본 미감에서 벗어났는가 | 그림마다 실루엣과 인쇄판을 직접 구성했다. 생성한 것은 인쇄 질감 한 장이다. |
| 굿즈로 만들 수 있는가 | D의 세 표식과 E의 우표가 축소에 강하다. E의 소인 속 작은 글자와 F의 가는 다리는 실물 교정 후 재단 여백을 정해야 한다. |
| 성인 이용자에게 맞는가 | 직접 목적지를 고르는 D와 사진이 중심인 E가 적합해 보인다. F의 친근함과 유아적인 인상의 경계는 연령대별 검증이 필요하다. |
| 그림이 빠져도 읽히는가 | 메뉴, 제목, 설명, 지도 버튼과 범례는 모두 텍스트다. 모바일에서 그림을 숨겨 너비를 확인했다. F의 하단 장면은 그림에 가장 많이 의존한다. |
| 장식이 꼭 필요한가 | 첫 화면의 별도 혜택 배지와 자동 연출은 제거했다. 번호는 범례, 소인은 적립, 점선은 경로에 사용했다. |

첫 캡처에서 도장 주변의 검은 사각형, E 승차권 아래 잘린 사진 설명, F의 세로로 늘어난 새를 확인했다. 잉크의 투명도 처리, 사진 버튼의 접근 가능한 이름, 새의 독립 좌표계를 고쳤다. 작은 화면에서 지명 위치에 맞춰 경로를 다시 그렸다. [최종 화면](PHASE_12_ART_DIRECTION.md)에서 비교할 수 있다.
