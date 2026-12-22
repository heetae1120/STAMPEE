# Phase 11-A 검색과 마케팅 결과

## 구현과 검증

| 항목 | 현재 상태 | 근거와 남은 일 |
|---|---|---|
| 최초 HTML과 메타 | LOCAL_VERIFIED | `server/search.mjs`, `server/http.mjs`와 `app/Discovery.tsx`. JS 실행 전 제목·h1·본문·상대 링크·canonical·공유 메타를 확인했다. 공개 상태와 대표 주소는 서버가 결정한다 |
| robots와 sitemap | LOCAL_VERIFIED | 로컬 HTTP 차단, 예약 도메인의 승인 모드 생성기, 마감·비공개 전환과 XML 제외를 시험했다. 운영 색인 기본값은 꺼짐이다 |
| 지역·분류·파트너·매장 | LOCAL_VERIFIED | 공개 모집 데이터로 연결되는 경로만 만든다. 조합형 페이지를 자동으로 늘리지 않는다. 공개 목록 전체 조회 비용은 규모가 커질 때 재측정한다 |
| GEO·AEO | LOCAL_VERIFIED | 안내 질문 13개, 편집 가이드와 FAQ, 내부 링크·JSON-LD를 생성한다. 실제 검색 순위, AI 인용, Google 리치 결과는 미검증이다 |
| CMS | LOCAL_VERIFIED | 019 이관, 게시 버전·승인·기간, 예약 게시·철회, 검색 정보 검증. 초안 편집이 공개본에 섞이지 않는지 확인했다 |
| 공유 | PARTIAL | 1200×630 카드, 주소 복사와 지원 기기 기본 공유를 구현했다. 카카오 호출 함수가 준비됐고 SDK 로딩과 실기기 공유는 대기 중이다 |
| 내부 분석 | LOCAL_VERIFIED | 020 이관과 `server/measurement.mjs`. 분석과 광고 동의 분리, UTM 허용 목록, 최초·최근 출처, 계정 연결·철회, SPA 조회, 신청·구매·환불 단일 기록을 검증했다 |
| 채널별 형식 | MOCK_VERIFIED | GA4 단독과 GTM dataLayer 우선순위, Meta Pixel·CAPI의 공통 이벤트 ID·금액과 일시 오류 재시도를 로컬에서 확인했다. 외부 태그와 영속 전송기는 비활성 또는 미구현이다 |
| 관리자 | LOCAL_VERIFIED | `/admin/marketing`에 동의한 세션의 전환과 유입, 별도 재무 권한으로 원장 실적을 표시한다. `/admin/operations`에서 설정 여부·발행·작업·결제 상태를 확인한다. 미수집·모의 매출과 실제 실적을 구분한다 |

`tests/seo.test.mjs`와 `tests/marketing.test.mjs`는 각 2건이다. release-browser와 release-e2e가 공개 화면과 운영 흐름을 추가로 검증했다. 조회 전환은 동의 후 1건, 다음 경로까지 2건, 철회 뒤 0건이었다. 같은 Mock 주문과 환불 승인을 반복해도 각각 한 건만 측정됐다. 시험 데이터의 외부 전송은 지원하지 않는다.

## 운영 전 경계

실운영 도메인, 소유권 확인, 검증된 사업자 정보, 최신 검색엔진 지침과 승인된 데이터 정책이 필요하다. 실제 검색 등록, 광고 또는 외부 분석 속성 시험은 수행하지 않았다. 임의 HTML 태그를 입력하는 관리자 기능도 제공하지 않는다. 승인된 전송 경로와 재시도·삭제·오류 대사, 별도 시험 속성 연결은 후속 검증 대상이다.

- [렌더링 구조](SEO_ARCHITECTURE.md) · [색인 정책](SEO_INDEXING_POLICY.md) · [편집 가이드](GEO_AEO_CONTENT_GUIDE.md)
- [전환 정의](MARKETING_EVENT_SCHEMA.md) · [동의 정책](MARKETING_CONSENT_POLICY.md) · [채널 등록](MARKETING_TRACKING_SETUP.md) · [측정식](MARKETING_KPI_DEFINITIONS.md)
