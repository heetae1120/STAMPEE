# STAMPY 디자인 시스템

Phase 08에서 정리한 구조에 [Phase 12 D안](PHASE_12_D_ROLLOUT.md)을 적용했다. **규칙의 원본은 루트의 [`DESIGN.md`](../DESIGN.md)**(토큰 값과 금지 규칙)이고, 이 문서는 그 규칙이 코드 어디에 있고 어떻게 쓰는지를 설명한다. 두 문서가 다르면 `DESIGN.md`가 맞다.

관련 문서: [브랜드](BRAND_GUIDELINES.md) · [컴포넌트](UI_COMPONENTS.md) · [모션](MOTION_GUIDELINES.md) · [반응형](RESPONSIVE_GUIDELINES.md) · [접근성](ACCESSIBILITY_GUIDELINES.md)

## 1. 층 구조

| 층 | 파일 | 내용 |
| --- | --- | --- |
| 토큰 | `app/styles/base.css` `:root` | 색, 상태 세트, 글자 크기 `--fs-*`, 간격 `--s-*`, 모서리 `--r*`, 그림자, 모션 `--dur-*`·`--ease-*`, 레이어 `--z-*`, 터치 `--tap` |
| 기본 요소 | `app/styles/base.css` | 버튼(`.btn`, `.btn-primary`, `.btn-ghost`, `.btn-sm`), 배지(`.badge-*`), 알림(`.notice` + `info/ok/warn/bad`), 카드, 포커스, 동작 줄이기 |
| 공용 컴포넌트 | `app/components/system.tsx` + `app/styles/system.css` (`ui-`) | 탭, 지표 타일, 진행 막대, 패널, 행 목록, 상태 배지, 스켈레톤, 빈·오류·권한 상태, 단계, 하단 고정 바, 표 |
| 일러스트 | `app/art/*` (`palette.ts`) | 마스코트, 섬, 보물지도, 스티커, 도장 자국·도장 도구 |
| 영역 스타일 | 공개 `home/pages/map/art.css`, 지도·표지 `atlas.css`, 공통 지면 `editorial.css`, 로컬 `phase02/operations.css`, 리뷰어 `reviewer/reviewer.css`(`rv-`), 사업자 `business/business.css`(`biz-`), 관리자 `admin/admin.css`(`ac-`), 분석 `analytics/analytics.css`(`an-`) | 영역 배치. 색·크기는 토큰만 |

영역 접두어는 섞지 않는다. 여러 영역이 같이 쓰는 것은 `ui-`로 올린다.

## 2. 토큰

값은 `DESIGN.md` 앞부분 YAML에 있다. 쓰는 원칙:

- **색**: 변수만. 새 hex 금지. 빨강은 마스코트·브랜드 도장 전용, 주요 행동은 코발트(`--grape`), 스탬프는 보라색 잉크(`--press`), 스티커는 다색 도안.
- **상태 세트**: `--{ok,info,warn,bad,demo,neutral,sticker}-{l,bd,ink}` = 배경·테두리·글자. 글자는 항상 `-ink`(4.5:1 이상). `--ok`·`--warn` 단색은 글자로 쓰지 않는다.
- **글자**: `--fs-12/13/14/16/18/21`. 12px 미만 금지. 제목은 `.h-display/.h1/.h2/.h3`. 본문·업무 제목은 Pretendard, 표지 제목은 Gasoek One(`--f-poster`), 번호와 워드마크는 Archivo Black(`--f-en`).
- **간격**: `--s-1…7` = 4/8/12/16/24/32/48.
- **모서리·그림자**: 평면은 직선, `--r-sm`(2) `--r`(4) `--r-lg`(6), `--shadow`·`--shadow-up`만.
- **모션**: `--dur-1/2/3` = .2/.3/.45s, `--ease-out` 기본, `--ease-pop`은 도장·스티커 등장만. → [모션](MOTION_GUIDELINES.md)
- **레이어**: `--z-header 30 · ribbon 40 · tabbar 50 · menu 70 · modal 80 · toast 90`.
- **터치**: `--tap` = 40px.
- **입력칸 테두리**: `--field-line`(= `--ink-3`, 바탕 대비 4.21~4.44:1). `--line`·`--line-strong`은 장식 선과 카드 테두리용이다.

크림 배경과의 대비는 ok-ink 4.91, info-ink 5.08, warn-ink 5.56, bad-ink 6.09, demo-ink 4.99, neutral-ink 8.41, grape 7.08, sticker-ink 5.46이다.

## 3. 데이터를 보여 주는 원칙

디자인 시스템 컴포넌트는 **표시만** 한다. 값은 호출하는 쪽이 서버(로컬 빌드) 또는 데모 저장소(공개 빌드)에서 받아 넘긴다.

- 로컬 빌드에서 서버 요청이 실패하면 `StateView kind="error"`와 다시 시도를 보인다. 데모 숫자로 바꾸지 않는다.
- 서버에 없는 값(예: 서버 카테고리가 없는 "홈데코 정원" 섬의 개수)은 0으로 꾸미지 않고 숨긴다.
- 지표 비율은 `server/analytics/kpi.mjs` 정의만 쓴다. 화면에서 새 비율을 만들지 않는다(사업자 대시보드의 진행 흐름은 건수만).
- 데모 데이터에는 "예시"·"데모" 표시를 붙인다(`--demo-*`).

## 4. 화면 규칙 요약

- 한 화면에 보이는 `.btn-primary`는 하나. 두 번째 폼은 `ActionForm secondary`, 사업자는 `.biz-primary` 하나.
- 테두리·그림자 있는 카드 안에 또 테두리 카드를 넣지 않는다. 패널 안의 지표 타일·추세 차트·제안·빈 상태는 테두리 없이 크림 바탕(`system.css`, `analytics.css`가 처리).
- 넓은 표는 `ScrollArea`로 감싼다.
- eyebrow는 페이지 h1 위에만.
- 이모지 아이콘, 새 캐릭터, 그라데이션·유리 효과·네온 금지.

## 5. 개발용 스타일 가이드

로컬 빌드(`npm run build:phase02`, `npm run local`)의 `/STAMPY/styleguide`. 공개 빌드에는 없다(`noindex`). 토큰 색은 `getComputedStyle`로 실제 값을 읽어 보여 주므로 문서와 코드가 어긋나면 바로 보인다.

## 6. 새 화면을 만들 때

1. `DESIGN.md`를 읽는다. 규칙과 다르게 해야 하면 먼저 묻는다.
2. 머리 → `PageHead` 또는 영역 머리, 숫자 → `Stats/Stat`, 목록 → `ui-rows` 또는 카드, 상태 → `Status`/`.notice`, 로딩·빈·오류 → `DataState`(`Skeleton`/`StateView`).
3. 영역 CSS에는 배치만 쓴다. 색·글자 크기·간격은 토큰.
4. 390px와 1440px에서 가로 넘침·터치 영역을 확인하고 동작 줄이기에서 한 번 본다.

## 7. 알려진 예외

| 예외 | 이유 |
| --- | --- |
| 리뷰어 캘린더 날짜 칸 320px에서 38px | 7열 고정. WCAG 2.2 최소(24px)는 충족 |
| 오래된 화면의 반 픽셀·스케일 밖 값(예: `14.5px`) | `DESIGN.md` 적용 범위: 고치는 화면부터 정리 |
| PDF 보고서 템플릿 색 상수 | PDF 렌더러는 CSS 변수를 못 읽어 같은 hex를 `server/reports/template.mjs`에 둔다 |

## 8. 상태별 UI

| 상태 | 쓰는 것 | 규칙 |
| --- | --- | --- |
| 로딩 | `Skeleton` | 결과 자리의 모양만. 숫자 0을 미리 보이지 않는다 |
| 빈 상태 | `StateView kind="empty"` | 왜 비었는지 + 다음 행동 1~2개. 패널 안에서는 테두리 없이 |
| 오류 | `StateView kind="error"` | 서버 문구 + 다시 시도. 데모로 대체 금지 |
| 권한 없음 | `StateView kind="denied"` | 401·403. 오류와 다른 문구·포즈 |
| 데모·개발 | `.notice` + `--demo-*`, 상단 띠 | 공개 데모와 로컬 개발 환경을 화면에서 구분 |
| 진행 상태 | `Status` | 점 + 글자. 색만으로 전하지 않음 |

## 9. 브랜드 그래픽 · 마스코트 · 스탬프 · 스티커

자세한 규칙은 [브랜드 가이드](BRAND_GUIDELINES.md). 요약:

- **마스코트**: `Mascot` 포즈 8종만 쓴다. 새 포즈·새 캐릭터·다시 그리기 금지. 표지의 깃발 포즈는 스티커북 소개를 연다. 빈 화면과 보상 안내에도 기존 포즈를 사용한다.
- **스탬프**: 재화. `--press` 도장 자국(`StampImprint`)과 코인(`StampIcon`), 숫자는 Archivo Black. "현금 가치 없음"을 스탬프 화면에 함께 둔다.
- **스티커**: 수집품. 다색 도안, `Sticker` 도감 27종, `StickerBook`. 스탬프와 색·표현을 섞지 않는다.
- **보물지도·섬**: 카테고리 탐색. 섬 숫자는 실제 데이터에서만 센다.

## 10. 레이아웃 · 모바일 · 접근성

- 레이아웃과 중단점: [반응형 가이드](RESPONSIVE_GUIDELINES.md). 본문 폭 `--wrap`, 모바일 기준 760px, 좌우 16px.
- 접근성: [접근성 가이드](ACCESSIBILITY_GUIDELINES.md). WCAG 2.2 AA, 대비 표, 키보드, 스크린 리더, 동작 줄이기.

## 11. 영역별 디자인 방향

| 영역 | 방향 | 이렇게 보이게 |
| --- | --- | --- |
| 공개·리뷰어 | 탐험과 수집의 즐거움 | 보물지도·스티커·도장 연출, 번호와 인쇄선, 넉넉한 여백 |
| 사업자 | 전문성과 신뢰 | 장식 줄이기, 숫자 타일·건수 퍼널·타임라인, 표, 근거 문구("계약 금액 아님" 등), 화면당 `.biz-primary` 하나 |
| 운영자 | 업무 효율과 가독성 | 촘촘한 행·표, 상태 배지, 사람이 읽는 작업 이름 + 원래 코드, 확인이 필요한 동작은 확인 대화상자 |
| 분석·보고서 | 데이터와 일치 | `kpi.mjs` 정의만, 막대 + "표로 보기", 지표 버전, 분모 0은 "계산 불가" |

세 영역 모두 같은 토큰과 `ui-` 컴포넌트를 쓴다. 다른 것은 밀도와 장식의 양이다.
