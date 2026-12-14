# D안 적용 기록 · Contemporary Graphic Atlas

2026-12-14 · `feature/phase-12-brand-redesign`

사용자가 [D안](PHASE_12_ART_DIRECTION.md)을 선택한 뒤 서비스에 적용했다. Phase 11.5의 `f813572`에서 분기한 작업을 이어받았다. 시안 비교가 끝난 시점은 `6ed21e9`이다. 앱과 정적 데모의 변경은 각각 `40cac1f`, `ad66e55`에 있다. 운영 배포와 결제 활성화는 진행하지 않았다.

## 적용 화면

로컬 회원 서버에 격리된 테스트 데이터를 연결해 Chromium으로 캡처했다. 데스크톱과 모바일은 각각 1440×844, 390×844다.

| 화면 | 데스크톱 | 모바일 |
| --- | --- | --- |
| 홈 | [표지](assets/phase12-d/home-1440.jpg) | [세로 표지](assets/phase12-d/home-390.jpg) |
| 보물지도 | [지도와 범례](assets/phase12-d/explore-1440.jpg) | [섬과 지명](assets/phase12-d/explore-390.jpg) |
| 로그인 | [양면 배치](assets/phase12-d/login-1440.jpg) | [입력란](assets/phase12-d/login-390.jpg) |
| 내 스티커북 | [펼침면](assets/phase12-d/my-stickerbook-1440.jpg) | [한 쪽씩 보기](assets/phase12-d/my-stickerbook-390.jpg) |
| 사업자 | [업무 현황](assets/phase12-d/business-1440.jpg) | [업무 메뉴](assets/phase12-d/business-390.jpg) |
| 관리자 | [운영 지표](assets/phase12-d/admin-1440.jpg) | [기간과 지표](assets/phase12-d/admin-390.jpg) |

![보물지도 데스크톱 화면](assets/phase12-d/explore-1440.jpg)

## 화면별 설계

- 홈의 두 대표 섬과 네 지명은 체험단 목록으로 연결된다. 전체 지도에서는 여섯 섬과 이름 목록 중 어느 쪽을 선택해도 같은 지역이 강조된다. 지도의 마스코트는 홈에서 스티커북 소개를 연다. 기존 스크롤 연출을 걷어내고 첫 화면에서 바로 탐색할 수 있게 했다.
- 체험단 목록, 상세, 브랜드 안내, 도움말과 정책은 제목, 선, 사진의 배치로 정보 단위를 나눈다. 기존 상품·장소 사진을 유지했다. 실제 위치를 보여 주는 지도와 취향을 고르는 보물지도는 별개다.
- 로그인·가입과 회원 화면에도 지면과 활자 체계를 이어간다. 스티커는 소장하는 기록, 스탬프는 교환할 때 쓰는 재화다. 도감의 기존 식별자와 획득·차감 규칙을 유지했다.
- 사업자·관리자, 주문·결제 화면과 통계 보고서는 같은 색과 선을 사용하되 표와 숫자의 가독성을 우선했다. 권한, API, DB, 주문·환불, 검수·보상 처리를 바꾸지 않았다.
- [기본 토큰](../DESIGN.md), [컴포넌트 구성](DESIGN_SYSTEM.md), [원본 및 라이선스](PHASE_12_ASSET_MANIFEST.md)를 함께 관리한다. 승인된 도안과 질감을 재사용하고 나머지 네 섬은 벡터로 그렸다. 새 이미지 생성이나 유료 서비스 사용은 없었다.

## 데이터와 경계

회원 서버에서는 기존 [카테고리 매핑](../app/phase02/islands.ts)과 모집 상태로 수를 계산한다. 홈데코 정원은 연결된 서버 카테고리가 없어 숫자를 생략하고 전체 목록을 안내한다. 실제 카테고리를 추가하는 작업은 남아 있다. 정적 데모의 상품·리워드 예시가 회원 서버의 빈 목록에 들어가지 않는다.

정적 데모에는 기존 빌드 설정대로 `noindex,nofollow`가 들어간다. 호스팅 서버의 검색 정책을 바꾸지 않았다. `classic.html`은 이전 사이트 보관본으로 유지했다. D/E/F 비교 페이지는 서비스 메뉴와 분리해 두었다.

## 재현 및 확인 결과

Node 24와 Chromium을 사용했다. 회원 서버 검사는 [README](../README.md)의 로컬 인증 실습을 준비하고 격리된 PostgreSQL, GoTrue와 로컬 전용 환경 파일을 사용한다. 아래 정적 빌드는 추적되는 데모를 다시 만든다.

```sh
npm run typecheck
npm run build:phase02
npm run build:production
npm run build:app
node design/phase12/build.mjs --offline
npm run check:public

npm run test:infra
npm test
npm run test:phase08
export STAMPY_CHROME=/usr/bin/chromium
node --test --test-concurrency=1 tests/{phase08,reviewer,admin,business,analytics,atlas}-browser.test.mjs
node --env-file=.stampy-local/auth.env --test --test-concurrency=1 tests/{hosted,release,rc}-browser.test.mjs
```

정적 데모는 `npm run serve`로 실행하고 기본 주소 `http://127.0.0.1:8080/STAMPY/`에서 확인한다.

| 구분 | 통과 | 실패 |
| --- | ---: | ---: |
| 인프라, 기본 회귀, Phase 08 | 16 | 0 |
| Chromium 회원·사업자·관리자·분석·탐색 및 [지도 전용 검사](../tests/atlas-browser.test.mjs) | 6 | 0 |
| 격리 DB를 사용하는 호스팅, 쿠폰, 출시 후보 브라우저 검사 | 3 | 0 |
| 합계 | 25 | 0 |

출시 후보 검사는 27개 화면을 320, 390, 430, 768, 1024, 1440, 1920px에서 확인했다. 문서 가로 넘침은 0건이었다. 홈의 주요 탐색 링크 대비는 7.08대 1이었다. 지도 전용 검사는 지명 간 겹침, 여섯 섬 선택, 스티커북·리워드 안내, 체험단 필터 이동을 확인한다. 별도로 정적 빌드와 단일 HTML 데모의 지도에서 목록과 상세로 이동하는 흐름을 확인했다.

모바일 검수는 Chromium 화면 크기 모의 실행이다. iOS Safari와 Android 실기기, 실제 PG 거래, 운영 서버 검증은 포함하지 않았다. 이번 검수는 디자인 변경에 관련된 범위를 다뤘다. 상용 출시 여부는 [출시 승인표](COMMERCIAL_ACTIVATION_CHECKLIST.md)를 따른다.
