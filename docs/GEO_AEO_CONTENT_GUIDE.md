# 질문과 검색 의도별 콘텐츠 운영

| 독자 | 찾는 정보 | 답변 경로 |
|---|---|---|
| 리뷰어 | 무료 체험단 신청, 가입과 선정, 미션, 교환 | /how-it-works, /faq, /guides |
| 방문자 | 주변 매장, 지역 맛집·카페, 블로그·인스타그램 공고 | /explore, /regions/지역명, /categories/분류코드 |
| 브랜드 | 체험단 모집 비용·방법, 승인, 미달·환불과 결과 보고 | /brands, /products, /faq |

`app/data/answers.ts`에 핵심 질문 13개가 있다. 첫 문장에 답을 쓰고 조건과 다음 행동을 이어 쓴다. 상호와 소재지, 금액, 리뷰 수, 인원 보장, 환불률은 승인 자료가 없으면 확정하지 않는다. 검색량·경쟁 강도·검색 순위·AI 인용 효과는 측정하지 않았다.

`/admin/content`에서 초안을 쓰고 제목·본문·요약·공유 그림·slug·검색 제목·설명·대표 경로와 검색 허용을 확인한다. 가이드 종류와 모두 대상을 선택한다. 지역은 공고의 정확한 지역명, 분류는 cafe, visit, blog 등 등록 코드와 일치시키면 해당 목록에 소개가 연결된다. 실제 이용 팁이나 교통·체험 조건처럼 고유 정보가 있을 때 작성한다. FAQ 종류는 질문을 제목으로, 답을 본문으로 작성한다. 정책 안내 가이드는 `/admin/policies`에서 승인된 버전으로 연결하고 실제 동의 문안을 대신하지 않는다.

저장 시 작성자와 수정자, 시각, 버전과 스냅샷을 기록한다. 게시 권한으로 즉시 게시 또는 KST 예약한다. 워커가 실행 시 계정과 게시 권한을 다시 확인한다. 수정·중단·보관은 예약을 무효화한다. 저장 초안의 종료 시각과 종류 변경이 게시본에 섞이지 않게 했다. 이력은 CMS 버전과 감사 로그에 남는다.

[Schema.org 공식 어휘](https://github.com/schemaorg/schemaorg/blob/be207d7aaa95bb46a8a9581ab3402463d53eeef9/data/schema.ttl)에서 WebSite, BreadcrumbList, FAQPage, Question, acceptedAnswer, mainEntity, Article, Service를 확인했다. 홈·경로·공개 질답·편집 기사·모집 서비스에 각각 대응한다. 회사와 매장 세부 정보 및 가격이 미확정이므로 Organization, LocalBusiness, Offer, Product는 보류한다. [Google FAQ 지침](https://developers.google.com/search/docs/appearance/structured-data/faqpage)은 네트워크 403으로 재확인하지 못했다. Rich Results Test와 실제 검색 표시 여부는 등록 이후 확인한다. llms.txt는 도입하지 않았다.
