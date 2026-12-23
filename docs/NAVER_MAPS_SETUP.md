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

### 서울 테스트 매장 지도

[테스트 지도](https://heetae1120.github.io/STAMPY/experiences/?view=map&samples=1)는 Pages의 지도 보기에서 별도로 연다. 실제 제휴·모집 정보와 분리하고 신청 기능을 제공하지 않는다. 서버용 빌드, 체험단 목록, 브랜드 관리, 신청 및 보상 데이터에는 넣지 않는다.

`app/data/seoul-samples.json`은 당시 네이버 방문자 리뷰가 5,000건 이상이었던 매장의 공개 집계와 좌표만 담는다. 리뷰 본문, 작성자, 사진, 전화번호는 수록하지 않는다. 블로그 리뷰, 키워드 투표, 다른 지도 서비스의 평점 및 리뷰 수를 합치지 않는다. 월 표기는 공개 자료의 기준월이며 실시간 조회나 현재 영업 확인을 의미하지 않는다. Geocoding 응답으로는 리뷰 수를 확인할 수 없다.

| 자료 | 확인 방법 | 반영 |
|---|---|---:|
| [2024.02 서울 상권별 자료](https://github.com/uing0ing0/datepop.final/tree/091f16bb36dbd54a14db35c162e43c49c234c27a/eagle_eye/data/crawl_result) | 맛집 CSV 6개에서 visitor_review_count, store_id, gps와 주소 확인 | 31 |
| [2025.02 방문자 집계](https://github.com/ALLAVO/SNU_FINTECH_starbucks_project/blob/b8f4f931f1940d73536b370256e07fad71260466/data/starbucks_review_num_with_district.csv) | Visitor_Reviews와 [매장 좌표](https://github.com/ALLAVO/SNU_FINTECH_starbucks_project/blob/d966fd7701b52855142f8f1dfecf6ab411b9dee7/data/starbucks_seoul_all_store_info.csv)를 지점명과 주소의 자치구로 대조 | 102 |
| [2026.05 방문자 집계](https://github.com/dongzoolee/hidden-bites/blob/b5554b23c377a069ee8f01eb1e85987186ae214d/datasets/naver-map-reviews-2026-05-13.json) | 방문자 리뷰 source_total, place ID, 도로명과 [서울 음식점 건물 자료](https://github.com/Jinonearth/seoul-restaurant-age)로 확인한 건물 중심 좌표 | 2 |

[행정경계 자료](https://github.com/vuski/admdongkor/tree/master/ver20261001)에서 매장 좌표와 주소의 구가 일치하는 곳을 고르고, 구별 식당과 카페·디저트 각 5곳으로 제한했다. 전체 25개 구에서 카페 116곳, 식당 19곳이다. 카페 중 102곳이 스타벅스여서 상권별 인기도 비교에는 적합하지 않다. 두 업종 모두 5곳인 구는 강남구와 마포구다. 등록된 식당은 이 외에 서초구 3곳, 성동구 4곳, 종로구 2곳이다. 카페가 5곳 미만인 구는 금천·도봉·성북구 각 3곳, 동대문·서대문·용산구 각 4곳이다. 추가 매장은 최신 방문자 리뷰와 위치를 대조하고 위 표와 브라우저 테스트의 수량을 함께 갱신한다.
