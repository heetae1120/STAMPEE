# 네이버 지도(내 주변 지도) 설정 안내

`/experiences?view=map`의 실제 지도는 NAVER Cloud **Maps** 상품의 Web Dynamic Map JavaScript SDK를 씁니다. 일러스트 보물지도(`/explore`)와는 다른 화면이에요.

## 새 애플리케이션 등록과 GitHub Pages 키 교체

기존 계정에 접근할 수 있으면 같은 계정에 STAMPY 전용 애플리케이션을 추가해도 돼요. HTTP 403만으로 계정을 바꿔야 한다고 판단할 수 없어요. 새 계정을 쓰는 경우에도 아래 절차는 같아요.

1. [네이버 클라우드](https://www.ncloud.com/)에서 쓸 계정으로 가입·로그인하고 본인 인증을 마쳐요. 결제수단이나 이용 계약이 필요하면 신청 전에 무료 한도와 초과 요금을 확인해요.
2. [Maps → Application](https://console.ncloud.com/maps/application)에서 **Application 등록**을 열어요. 서비스가 처음이라면 Maps 이용 신청 화면이 먼저 나타날 수 있어요.
3. 이름은 `stampy-web`처럼 알아보기 쉽게 적고 **Dynamic Map**(웹 지도)과 **Geocoding**(주소를 좌표로 변환)을 선택해요. 현재 주소 찾기 기능에는 Reverse Geocoding이나 경로 탐색이 필요하지 않아요.
4. Web 서비스 URL에 `https://heetae1120.github.io`를 등록해요. 경로와 검색 조건은 빼요. 로컬 실연동 시험이 필요할 때만 `http://127.0.0.1:8080`도 추가해요. Render 또는 자체 도메인은 주소를 정한 후 추가해요.
5. 저장한 애플리케이션의 인증 정보에서 브라우저용 **Client ID / Key ID**만 복사해요. Client Secret, 계정 비밀번호와 액세스 키는 GitHub 변수, 소스, 채팅에 넣지 않아요.
6. [STAMPY 저장소 → Settings → Secrets and variables → Actions → Variables](https://github.com/heetae1120/STAMPY/settings/variables/actions)에서 **New repository variable**을 눌러요. 이름은 `NAVER_MAP_CLIENT_ID`, 값은 복사한 공개 ID만 넣어요. 같은 이름이 있으면 그 값을 수정해요. 이 설정은 공개 사이트의 브라우저에 전달돼요. 네이버 로그인을 위한 `NAVER_CLIENT_ID`와 구분해요.
7. [Publish STAMPY static demo](https://github.com/heetae1120/STAMPY/actions/workflows/pages.yml)에서 **Run workflow**를 누르고 `main`을 골라요. 두 번째 **Test the proposed NAVER_MAP_CLIENT_ID…** 항목만 체크해요. 첫 번째 **Publish…**는 비워 둬요. 실제 공개 주소를 연 격리된 Chrome에서 새 ID로 핀 표시와 증산로21길 8-5 주소 변환을 확인해요. API 사용량에 포함될 수 있어요. 검사 결과만 남고 공개 사이트는 유지돼요.
8. 검사 성공 후 교체할 때만 첫 번째 **Publish…** 항목을 체크해 실행해요. 새 ID가 설정돼 있으면 게시 직전에 다시 검사해요. 실패하면 업로드 전에 멈춰요. 게시 후에는 공개 설정 파일 일치와 모바일·PC에서 핀을 눌러 상세 화면까지 확인해요. 기존 앱은 검증을 마친 뒤에만 중지해요.

저장소 변수 변경이나 Git 푸시만으로는 게시되지 않아요. 두 항목을 모두 비워 실행하면 현재 공개 사이트만 검사해요. 변수가 없는 상태에서 게시하면 저장소의 `assets/map-config.js`를 사용해요. 되돌릴 때는 이전에 정상 동작했던 공개 ID를 복구하고 다시 검사·게시해요. 기존 파일의 ID로 돌아가려면 기존 앱과 URL 등록이 유효한지 확인한 뒤 변수 삭제 후 다시 게시해요. 서버 호스팅 설정은 별도로 관리해요.

공식 자료 · [Client ID 발급](https://navermaps.github.io/maps.js.ncp/docs/tutorial-1-Getting-Client-ID.html) · [주소와 좌표 검색](https://navermaps.github.io/maps.js.ncp/docs/tutorial-3-geocoder-geocoding.example.html)

## 기존 연동 기록

2026-11-24에 Web 서비스 URL을 특정 페이지에서 사이트 주소로 바꾼 후 Dynamic Map 인증을 확인했어요. SDK를 불러올 때 `ncpKeyId`와 `submodules=geocoder`를 사용해요. 지도 화면의 네이버 로고와 저작권 표시를 가리지 마세요.

## 매장 위치 데이터 원칙

- 공개 지도에는 운영 콘솔에서 **주소·좌표·영업 여부를 모두 확인해 '검증 완료'하고 '지도 노출 승인'까지 한 매장만** 표시돼요.
- 카탈로그의 예시 매장(`app/data/catalog.ts`의 `VENUES`)은 가상의 매장이고, 좌표는 동네 중심 근사값이에요. '데모 매장으로 미리보기'를 켰을 때만 `가상 매장` 표시와 함께 보이고, 검증·노출 승인이 막혀 있어요.
- 레거시 `campaigns.html`의 근사 좌표는 새 서비스로 옮기지 않았어요.

## 주소 → 좌표 변환 (Geocoding)

1. 매장 등록 화면에서 도로명과 건물 번호를 포함해 주소를 입력하고 **주소로 핀 찾기**를 눌러요. 방문 안내에는 층·호수를 보존하고 네이버 지도 검색에는 건물 번호까지만 사용해요.
2. Web Dynamic Map SDK의 geocoder 모듈로 조회해 건물 주소 한 건이 일치할 때만 위도·경도를 채워요. 검색 도중 주소가 바뀌면 이전 응답을 무시해요. 주소를 고치면 두 좌표를 다시 지정해야 해요.
3. 검색이 안 되면 **네이버 지도에서 대조**로 건물을 확인한 뒤 **지도에서 직접 찍기**를 눌러 지도를 확대하고 해당 건물을 선택해요. 네이버 지도에서 확인한 좌표를 직접 입력할 수도 있어요. 잘못된 좌표나 국내 범위 밖의 위치는 저장하지 않아요.
4. 운영자는 매장 검증 화면에서 주소와 핀을 대조하고 영업 여부를 별도로 확인해요. 매장 수정 시 검증과 공개 승인이 취소돼요. 캠페인에 저장한 주소·좌표가 승인된 매장 정보와 다르면 지도에서 제외돼요.

2026-12-23에 GitHub Actions의 새 공개 ID로 [실제 지도와 주소 검색을 검사](https://github.com/heetae1120/STAMPY/actions/runs/51256813436)했어요. 네이버가 HTTP 200을 반환했고 지도에 핀이 표시됐어요. 새 ID는 배포용 설정에만 적용돼요. 이전 ID를 쓰는 로컬 환경에서는 주소 변환이 거절될 수 있어요.

실연동을 다시 확인하려면 `npm run serve`로 8080 포트에 공개 데모를 띄우고 다른 터미널에서 `NAVER_BROWSER_TEST=1 STAMPY_CHROME=/usr/bin/chromium node --test tests/naver-geocoding.test.mjs`를 실행해요. 기본 자동 검사에서는 이 외부 요청을 생략해요.

### 마이트피자 공개 데모

- 사용자 제공 주소는 서울 은평구 증산로21길 8-5 1층이에요. [도로명주소 자료](https://github.com/chris910512/address-search/blob/main/resources/202211_address/seoul.txt)에서 은평구 신사동 25-38에 해당해요.
- 네이버가 도로명 주소에 반환한 위도 37.5960897, 경도 126.9138359를 사용해요. 건물 기준 좌표이며 층 정보는 방문 안내에 포함해요.
- 핀과 상세 화면에 쓰는 이미지는 첨부 이미지를 참고해 재생성한 시안이에요. 원본 확보 후 교체해요. 데모는 매장 검증·공개 승인 및 실제 접수와 분리돼요.

## 위치 정보와 개인정보

'내 주변' 검색은 브라우저 위치 권한을 요청해요. 받은 좌표는 소수 셋째 자리(약 100m)로 줄여 화면에서만 쓰고 저장하지 않아요. 권한이 없어도 지역 필터와 지도 이동으로 탐색할 수 있어요.

### 서울 식당과 카페를 포함한 체험단 지도

[기존 지도](https://heetae1120.github.io/STAMPY/experiences/?view=map)에서 서울 25개 자치구의 식당과 카페를 각 5곳씩 볼 수 있다. 식당 125곳에는 마이트피자가 포함된다. 카페 125곳 중 스타벅스는 구별 한 곳이다. 예전 samples=1 링크도 같은 지도를 연다.

- Pages의 기본 모집 상태는 전체다. 마이트피자 외 249곳은 모집 인원 20명을 예시로 표시한다. 테스트 상세는 실제 제휴·신청·보상과 연결하지 않는다. 모집 상태를 좁히면 체험단 공고만 남는다. 매장명과 주소 검색, 자치구, 업종, 내 주변, 지도 영역 필터는 같은 결과 목록을 사용한다.
- [방문자 리뷰 5,000건 이상만 보기](https://heetae1120.github.io/STAMPY/experiences/?view=map&reviews=5000)를 선택하면 자료 기준을 충족한 56곳만 남는다. 식당 19곳, 카페 37곳이다. 월 표기는 공개 자료의 기준월이다. 방문자 합계가 없는 193곳은 미확인으로 표시한다. 마이트피자는 별도 체험단 공고이며 리뷰 수 필터에서는 제외한다.
- 현재 영업 여부와 실시간 리뷰 수를 보증하지 않는다. 블로그 리뷰, 키워드 투표, 다른 서비스 평점은 합산하지 않는다. 매장별 리뷰 본문이나 작성자 정보는 수록하지 않는다. 지도 위치 예시는 GitHub Pages에서만 사용하는 데이터로 실제 회원·브랜드 정보에 등록하지 않는다.

| 자료 | 확인 방법 | 반영 |
|---|---|---:|
| [2024.02 서울 상권별 자료](https://github.com/uing0ing0/datepop.final/tree/091f16bb36dbd54a14db35c162e43c49c234c27a/eagle_eye/data/crawl_result) | 맛집 CSV 6개에서 visitor_review_count, store_id, gps와 주소 확인 | 29 |
| [2025.02 방문자 집계](https://github.com/ALLAVO/SNU_FINTECH_starbucks_project/blob/b8f4f931f1940d73536b370256e07fad71260466/data/starbucks_review_num_with_district.csv) | Visitor_Reviews와 [매장 좌표](https://github.com/ALLAVO/SNU_FINTECH_starbucks_project/blob/d966fd7701b52855142f8f1dfecf6ab411b9dee7/data/starbucks_seoul_all_store_info.csv)를 지점명과 주소의 자치구로 대조 | 25 |
| [2026.05 방문자 집계](https://github.com/dongzoolee/hidden-bites/blob/b5554b23c377a069ee8f01eb1e85987186ae214d/datasets/naver-map-reviews-2026-05-13.json) | 방문자 리뷰 source_total, place ID, 도로명과 [서울 음식점 건물 자료](https://github.com/Jinonearth/seoul-restaurant-age)로 확인한 건물 중심 좌표 | 2 |
| [행정안전부 일반음식점 인허가](https://www.data.go.kr/data/15045016/fileData.do) | [서울 음식점 나이 지도](https://github.com/Jinonearth/seoul-restaurant-age)에서 음식점명과 건물 도로명주소 확인. Overture Maps 건물의 중심점 사용 | 105 |
| [소상공인시장진흥공단 상가정보](https://www.data.go.kr/data/15083033/fileData.do) | [2026.09 가공 자료](https://github.com/kodaeung12/nearby-plan-b/tree/ce9f268b7e43dc78fc6cb44a0be106fff24a35c7/public/korea) 중 서울 카페·베이커리의 상호, 도로명주소 및 좌표 | 88 |

[행정경계 자료](https://github.com/vuski/admdongkor/tree/master/ver20261001)로 주소와 좌표의 자치구를 교차 확인했다. 음식점 건물 위치는 출입구와 다를 수 있다. 건물 자료 출처는 [Overture Maps](https://overturemaps.org/)와 [© OpenStreetMap 기여자](https://www.openstreetmap.org/copyright)이며 해당 파생 좌표는 [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)에 따라 [공개 JSON](../app/data/seoul-samples.json)에서 확인할 수 있다.

유지보수 시 `npm run build:app` 후 `node --test tests/pages-products.test.mjs`에서 매장 중복, 구별 수량, 검색과 필터를 검사한다. 공개 브라우저 시험은 `tests/pages-products-browser.test.mjs`에서 실행한다.


### 테스트 방문 체험단 핀과 로고

모든 매장은 지도상 좌표에 개별 핀을 하나씩 고정한다. 축소 시 핀이 겹칠 수 있다. 지도 확대, 매장 검색, 자치구 필터, 목록의 상세 보기로 각 매장에 접근할 수 있다. 배율 11 이하, 12~13, 14~15, 16 이상에서 각각 36, 56, 120, 156px 너비의 핀을 사용한다. 작은 핀은 로고와 인원, 큰 핀은 매장명까지 표시한다. 핀을 누르면 상세로 바로 이동한다.

기존 마이트피자는 원래 상세 주소를 유지한다. 추가 매장은 [고수닭갈비 예시](https://heetae1120.github.io/STAMPY/experiences/?visit=고수닭갈비)처럼 고유한 매장명을 사용해 정적 호스팅에서 직접 열 수 있다. GitHub Pages의 체험단 목록과 지도는 `app/data/seoul-map.ts`의 테스트 매장 249곳을 공유한다. 회원 신청 데이터에는 추가하지 않는다.

[전체](https://heetae1120.github.io/STAMPY/experiences/) 257건은 [배송형](https://heetae1120.github.io/STAMPY/experiences/?kind=delivery) 7건과 [방문형](https://heetae1120.github.io/STAMPY/experiences/?kind=visit) 250건으로 구성된다. 방문형은 서울 25개 자치구별 10곳씩이다. 일정이 없는 테스트 매장은 모집 상태가 전체인 경우에만 기존 공고 뒤에 표시한다. 한 페이지에 최대 12건을 표시하며 테스트 매장 상세에서 목록으로 돌아오면 검색어, 자치구와 페이지를 복원한다. 중복 이름 및 미등록 매장의 링크를 확인하고, 명칭 변경 시 기존 상세 링크에 유의한다.

- 추가 매장의 로고는 네이버 지도 등록 원본과의 일치 여부를 확인하지 못했다. 지도 및 구글 검색 요청이 이 환경에서 HTTP 403으로 차단됐다. 마이트피자는 기존 파일을 유지했다.
- 스타벅스 25개 지점, 맥도날드, 블루보틀, 하이디라오, 쉐이크쉑은 [SVLogo의 공개 벡터 파일](https://github.com/shindgew/SVLogo/tree/5dabd7195ca39d07634ab438235e0aae879e522b)을 사용한다. 던킨은 [AtlasLogo의 공개 벡터 파일](https://github.com/steveanh2203/atlaslogo/blob/0936be7ba9d18ed2543b13450f3941ed3fb934cd/logos/merchants/dunkin.svg)을 사용한다. 상표는 각 소유자에게 귀속되며 제휴를 의미하지 않는다.
- 나머지 219곳은 매장명을 활용한 임시 문자 로고로 표시한다. 실제 제휴 전 로고 원본과 사용 승인을 받아 교체한다. 이미지가 확보되면 `assets/venues/marks/`에 추가하고 `brandImage`의 매핑과 테스트의 매장 수량을 갱신한다.
