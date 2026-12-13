# 내부 선택 분석 v1

`measurement_events`에는 UUID, 이름, 버전, 발생 시각, 사용자 유형, 분석 전용 세션, 최초·최근 유입, 동의 스냅샷, browser/server 출처와 internal_only 결과가 있다. 해당될 때만 캠페인 UUID, 상품, 주문 UUID, 금액과 LOCAL·MOCK·TEST를 저장한다. 이벤트에서 회원·인증 세션·결제 키를 제외한다. 회원과의 연결은 별도 만료 세션에만 둔다.

| 기록 지점 | 이름 |
|---|---|
| SPA 경로와 탐색 | page_view, view_campaign_list, search_campaign, view_campaign, view_map, view_business_landing, view_service_product, reward_view |
| 가입 화면, 브랜드 선택, 신청 폼 포커스 | sign_up_start, business_signup_start, application_start |
| 이메일 확인·로그인·프로필 | sign_up_complete, business_signup_complete, login, reviewer_onboarding_complete |
| 저장된 찜, 신청, 선정 및 체험 완료 | add_to_favorites, application_complete, reviewer_selected, experience_complete |
| 첫 제출·승인·원장 생성·교환 접수 | review_submitted, review_approved, stamp_earned, sticker_earned, reward_redemption_complete |
| 인증 제출·승인, 작성·제출·검토 승인 | business_verification_submitted, business_verification_complete, campaign_draft_created, campaign_submitted, campaign_approved |
| 견적·주문·영수 확인·권리 사용·다운로드·취소 | quote_generated, begin_checkout, purchase, repeat_purchase, free_promotion, campaign_published, report_downloaded, refund |

클라이언트 POST `/api/v1/tracking/events`는 위 첫 두 행만 받는다. 같은 세션·이름·요청 UUID를 한 번만 저장한다. 사용자가 검색한 문자열이나 결제 성공 URL은 보내지 않는다. 브랜드 선택은 가입 시작 뒤의 별도 단계다. 주문 생성은 checkout 시작이며 결제 승인은 서버의 sale_events 승인 트랜잭션에서만 기록한다. 0원은 별도 이벤트다. 승인 중복은 주문별 하나, 환불은 환불 UUID별 하나로 제한한다. 복구 시 원장과 함께 커밋하거나 함께 롤백한다. 선택 분석 오류는 저장점에서 되돌린다. 외부 작업 큐를 실행하지 않는다.

GA4 표준 대응은 page_view, sign_up, login, search, add_to_wishlist, view_item, begin_checkout, purchase, refund다. 나머지는 자체 정의다. Meta는 CompleteRegistration, ViewContent, InitiateCheckout, Purchase의 미리보기만 제공한다. 채널별 미리보기와 재시도는 `tests/marketing.test.mjs`에서 확인한다.
