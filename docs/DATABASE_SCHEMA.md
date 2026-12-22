# PostgreSQL 논리 스키마

기존 이관을 보존한 019 검색·편집, 020 선택 분석과 상태, 021 원장 보호 및 실습 테이블 목록은 [Phase 11 인벤토리](PHASE_11_INVENTORY.md)와 [구현 보고서](PHASE_11_A_REPORT.md)에서 확인한다.

## Phase 10 이관

| 이관 | 테이블과 제약 |
| --- | --- |
| 015 | commerce_versions 복합 기본 키와 commerce_quotes 원본 불변, coupon_claims 예약, SUPER_ADMIN에 여섯 권한 추가 |
| 016 | sale_orders 단일 활성 주문, sale_payments 단일 승인 작업, sale_rights 복합 외래 키와 단일 배정, sale_events 추가 전용, sale_alerts 및 pg_inbox 중복 방지, simulated_pg 독립 시험 상태 |
| 017 | sale_refunds 진행 중 한 건, 거래 참조 유일성, 요청·종료 이력 보호, sale_evidence와 조회 재시각 |
| 018 | sale_statements 고유 참조 및 NULL 포함 중복 방지, sale_costs 귀속비. 모두 추가 전용 |

실습은 PostgreSQL 17을 사용했다. 018의 NULLS NOT DISTINCT는 PostgreSQL 15 이상이 필요하다. 인증 DB는 회원 외래 키와 비공개 자료가 있어 기존 일반 이전 도구를 사용하지 않는다.

## Phase 09-C 이관 013·014

[013](../server/migrations/013_compliance.sql)은 012의 조직 소속·동의·관리자 역할을 확장하고 [014](../server/migrations/014_compliance_history.sql)는 09-B 통합 문구, 이력 보호 트리거와 인덱스를 추가한다. 기존 이관 체크섬은 유지한다.

- organization_checks 1대1 verification_cases와 1대다 verification_versions를 연결한다. organization_id와 revision이 신청 차수를 식별하고 version은 상태 전이 충돌을 방지한다. verification_claims의 fingerprint는 고유하다. verification_history와 verification_lookups는 추가 전용이다.
- private_evidence는 조직·생성자·객체 키·종류·보존 및 삭제 상태를 가진다. evidence_tickets는 파일·계정·만료와 소모용 HMAC을 보관한다. 제출 목록은 UUID 배열이며 서버가 행 잠금으로 소유권과 삭제 여부를 검사한다.
- privacy_requests는 본문·답변 암호문과 담당자, version을 관리한다. retention_rules는 범주·버전별로 분리하고 retention_runs에 실행자와 후보 집합·완료 시각을 기록한다. sensitive_access는 요청 ID로 감사 이벤트와 연결한다.
- policy_versions의 키는 policy와 version이다. 현행·과거 본문을 consent_events와 같은 식별자로 찾는다. channel_rules의 채널별 버전과 campaign_terms의 승인 시점 스냅샷을 보존한다. usage_events는 리뷰 차수와 작성자, 캠페인 및 이용 허락·철회 기록이다.
- 기존 operations.shipping 열은 인증 서버에서 암호문 객체를 담는다. 레거시 개발 DB의 가상 배송 자료는 별도 환경에 유지한다. identity_runtime DB를 일반 샘플 DB로 가져올 수 없다.

## Phase 09-B 이관 012

[계정 모델](ACCOUNT_MODEL.md)과 server/migrations/012_identity.sql을 기준으로 한다. accounts와 account_roles, memberships의 키를 그대로 유지하고 members와 organization_checks로 확장한다. 외부 subject, 동의, 세션과 일회용 인증 데이터는 분리한다. 브라우저에 DB를 직접 공개하지 않는다. identity_runtime이 설정된 DB는 휴대용 개발 스냅샷에서 제외한다. 운영 이관에는 별도 백업, 접근 권한 및 복원 검증이 필요하다.

## Phase 02 구현 스키마

실제 DDL은 [001_campaign_core.sql](../server/migrations/001_campaign_core.sql)에 있다. 테스트 계정 식별자·역할·조직 멤버십을 분리했고, 향후 인증 연결은 `accounts.auth_subject`로 고려했다. `dev_sessions`는 개발 환경에 한정된다. 캠페인·신청·체험 상태는 관계형 테이블이며 상세 조건·검수 체크와 가상 배송 정보에 JSONB를 사용한다. 신청 고유 키는 캠페인+리뷰어이고, 원장의 승인 리뷰 FK와 계정+스티커 조합도 고유하다. 수정 이력·알림을 별도 테이블에 기록하고, 마이그레이션은 체크섬과 적용일을 저장한다.

아래는 상용 서비스 목표 모델이다. Phase 02의 실제 스키마에는 주문·PG·사업자 인증·리워드 배송 테이블이 없다. 실제 운영 데이터 이전 및 개발 시드 반입 절차는 추가하지 않았다.

1차 설계 계약. 실제 DDL·마이그레이션은 로드맵 1단계에 작성한다. PK는 UUID 기본, FK 명시 및 검증, UTC `timestamptz`와 화면 KST, 금액은 KRW 정수 `bigint`, 스탬프는 별도의 정수 단위로 저장한다. 개인정보 필드는 전용 스키마 또는 제한된 테이블과 서비스 권한으로 격리한다.

| 영역 | 테이블 및 핵심 열 | 제약·읽기 범위 |
| --- | --- | --- |
| 계정 | `users(id, auth_subject, status)`, `profiles(user_id, nickname, intro)`, `reviewer_channels(user_id, channel, url, verified_at)`, `user_consents(user_id, policy, version, accepted_at)`, `sessions(id_hash, user_id, encrypted_refresh_token, expires_at, revoked_at)` | 인증 주체 고유, 외부 채널 URL 등록과 실제 소유 인증 구분. 동의 이력 보존 |
| 조직·권한 | `organizations(id, state)`, `memberships(org_id, user_id, role, state)`, `org_invites(org_id, email, token_hash, expires_at)`, `operator_grants(user_id, permission, revoked_at)` | 조직별 고유 회원, 초대 토큰 단건 소비. 운영 권한은 서버에서만 부여 |
| 사업자·매장 | `business_verifications(org_id, state, evidence_asset_id, reviewed_by, reviewed_at)`, `brands(org_id, slug, name)`, `venues(org_id, brand_id, address, coordinates, verification_state, map_approved)`, `venue_checks(venue_id, address_ok, coords_ok, operating_ok, verifier_id)`, `brand_inquiries(contact_ref, state, consent_at)` | 사업자 증빙은 비공개. 브랜드/매장 소속을 복합 FK로 강제. 지도는 검증·승인·공개 캠페인 조건 모두 통과한 항목만 |
| 서비스 상품 | `service_products(id, code, state)`, `service_product_versions(product_id, version, price_krw, reviewer_quota, terms_version, effective_at)` | 상품/버전 고유. 판매 시점 스냅샷을 쓰며 게시된 버전은 불변. 과세/포함 항목은 승인된 정책으로 명세 확장 |
| 주문 | `orders(org_id, buyer_id, status, currency, total_amount, order_ref, expires_at, version)`, `order_items(order_id, product_version_id, title_snapshot, unit_price, quota_snapshot, quantity, terms_version)` | 주문 외부 참조 고유, KRW 및 양수 금액. 원시 API 입력으로 금액 덮어쓰기 금지. 상품 단위와 정원 스냅샷 |
| 결제·취소 | `payments(order_id, provider, provider_order_id, provider_payment_key, status, approved_amount, cancelled_amount)`, `payment_operations(payment_id, kind, key, request_digest, status, next_attempt_at)`, `refunds(payment_id, amount, reason_code, requested_by, approved_by, provider_cancel_id, status)` | PG별 주문 참조·거래 키 고유, 주문별 승인 결제 최대 1건(부분 고유 제약은 승인 이력이 남는 상태에 적용), 환불 합계·예약액 ≤ 승인액, 결제 행 잠금. 환불과 공급 중단은 별개 이력 |
| 결제 이벤트·대사 | `payment_events(provider, event_key, payload_hash, received_at, verified_at, processing_state)`, `reconciliation_runs(run_id, date_range, status)`, `reconciliation_items(run_id, order_id, difference_type, state)` | 이벤트 유일 키, 감사 목적의 최소 비식별 필드. 조회/정산 차이는 조치 상태와 별도 기록 |
| 구매 권리 | `campaign_entitlements(order_item_id, unit_no, org_id, quota, state, campaign_id)` | `(order_item_id, unit_no)`와 할당된 `campaign_id` 고유. 결제 승인 후 생성, 같은 권리로 하나의 캠페인만 개설. 취소/환불 시 정책에 따라 회수 또는 검토 |
| 캠페인 | `campaigns(org_id, brand_id, venue_id, slug, kind, publish_state, quota, recruit_start, recruit_end, announce_at, review_due, stamp_amount, sticker_id, version)`, `campaign_channels(campaign_id, channel)`, `campaign_missions(campaign_id, version, criteria)`, `campaign_state_events(campaign_id, from, to, actor_id)` | 슬러그 고유, 정원 양수, 일정 순서 검증. 방문형 매장 FK와 소속 검증. 초안/승인/공개/종료를 저장하고 예정/모집/마감은 서버 시간 계산 |
| 신청·체험 | `applications(campaign_id, reviewer_id, channel, channel_url, plan, status, version)`, `application_events(application_id, from, to, actor_id, at)`, `experience_schedules(application_id, starts_at, ends_at, state)` | 캠페인당 한 리뷰어 1행. 신청 취소 후 재신청은 승인된 정책과 이벤트 이력으로 처리. 정원은 캠페인 잠금 안에서 검증 |
| 리뷰 | `reviews(application_id, status, current_version, decision_version)`, `review_submissions(review_id, version, url, memo, disclosure_confirmed, submitted_at)`, `review_decisions(review_id, submission_version, reviewer_operator_id, decision, criteria_result, note)` | 신청당 리뷰 1행, 버전별 제출·결정. 승인 시 신청 완료, 지급/스티커/알림을 같은 거래에 묶음 |
| 스탬프·스티커 | `stamp_wallets(user_id)`, `stamp_ledger(user_id, kind, amount, source_id, semantic_key, created_at)`, `sticker_defs(code, art_key, series)`, `user_stickers(user_id, sticker_id, review_id, acquired_at)` | 원장 append-only, 의미 키 고유, 0 금지와 거래 유형별 부호, 동일 지갑 잠금으로 음수 방지. 잔액은 원장 합계, 스티커는 사용자·스티커 고유 |
| 교환·배송 | `rewards(brand_id, slug, stamp_cost, per_user_limit, state)`, `reward_inventory(reward_id, available)`, `inventory_moves(reward_id, delta, source_id, reason)`, `redemptions(user_id, reward_id, cost_snapshot, status)`, `shipping_details(redemption_id, encrypted_fields, key_version, expires_at)`, `shipments(redemption_id, carrier, tracking, shipped_at, delivered_at)` | 재고 0 이상, 사용자 한도 검증. 교환과 재고·차감은 단일 거래. 배송 필드는 별도 암호화와 열람 기록 |
| 보고서·등급 | `campaign_reports(campaign_id, version, snapshot, generated_at, published_at)`, `reviewer_grade_rules(version, config, effective_at)`, `reviewer_grade_history(user_id, rule_version, grade, aggregates, calculated_at)`, `campaign_recommendations(user_id, campaign_id, rule_version, reason_code, expires_at)` | 조직별 보고서. 집계 기준/시점 표시, 추정 매출·SNS 지표를 실적으로 표기하지 않음. 등급은 완료율·기한·이행 기준 |
| 시스템 | `notifications(user_id, type, ref_id, read_at)`, `notification_preferences(user_id, channel, kind, enabled)`, `outbox_events(topic, key, status, lease_until, attempts, next_attempt_at)`, `delivery_attempts(outbox_id, channel, attempt, state)`, `audit_events(actor_id, org_id, action, target, reason, request_id, created_at)`, `idempotency_records(scope, key, digest, response_ref, expires_at)`, `file_assets(owner_ref, object_key, purpose, state)` | 알림·외부 발송 구분, 감사 append-only 및 개인정보 제외, 멱등키 범위 고유, 파일 키 비공개 |

## Phase 03 사업자 스키마

| 모델 | 용도 |
| --- | --- |
| `brands`, `venues` | 조직 소속, 브랜드 프로필, 매장 위치와 검증·지도 승인, 편집 버전 |
| `campaigns.brand_id`, `campaigns.venue_id` | 기존 캠페인의 선택 관계. 조직·브랜드 조합에 외래키 적용 |
| `service_products`, `service_product_versions` | 활성 상태, 노출, 수량과 기간, 옵션 단가의 전체 설정과 수정 이력 |
| `business_candidates` | 신청별 관심 상태와 후보 최초 제출 시각·사용자 |
| `business_inquiries`, `business_inquiry_replies` | 조직 문의, 캠페인·신청 연결, 연락 정보, 견적 스냅샷, 처리 상태, 답변 |
| `business_settings` | 조직의 업무용 이메일 |

기존 `memberships`, `campaigns`, `applications`, `operations`, `reviews`, `notifications`를 재사용합니다. 사업자 보고서는 운영 상태와 승인 콘텐츠를 조회해 생성합니다. Phase 02 파일형 DB에는 추가 마이그레이션만 적용합니다. 재사용 권리와 실제 주문은 후속 모델에서 관리합니다. [권한](BUSINESS_PERMISSIONS.md)

## Phase 04 리뷰어 스키마

| 모델 | 용도 |
| --- | --- |
| `reviewer_profiles` | 계정별 공개 설정, 관심사·지역·채널, 알림 수신 설정, 활동 제한 |
| `campaign_bookmarks` | 계정·캠페인 조합의 고유한 찜 기록 |
| `reviewer_review_drafts` | 신청별 임시 저장. 최종 제출 시 기존 리뷰 제출 테이블에 기록 |
| `operations` 추가 필드 | 희망 방문, 발송·수령·체험 완료 날짜 |
| `reviewer_levels`, `reviewer_current_level`, `reviewer_level_history` | 등급 정책, 현재 등급, 변경 기록 |
| `reviewer_achievement_definitions`, `reviewer_achievements` | 업적 정의와 고유 획득 기록 |
| `reviewer_policy` | 추천 가중치 |
| `reviewer_cases`, `reviewer_case_replies`, `reviewer_activity_exceptions` | 문의와 답변, 활동 지표에서 제외하는 예외 처리 |

추가 마이그레이션 `003_reviewer_experience.sql`은 기존 원장과 캠페인·사업자 자료에 이어서 적용됩니다. 실데이터 통계와 캘린더는 기존 신청·방문·배송·리뷰·감사 데이터에서 집계합니다. [활동 집계 기준](REVIEWER_ACTIVITY_POLICY.md)

## Phase 06 관리자 콘솔 스키마

| 마이그레이션 | 모델 | 용도 |
| --- | --- | --- |
| `004_admin_permissions.sql` | `admin_roles`, `admin_role_assignments` | 관리자 역할 8종과 권한 배열, 계정별 배정 |
| | `stampy_append_only()` 트리거 | `audit_events`·`stamp_ledger`의 UPDATE·DELETE·TRUNCATE 차단 |
| `005_admin_work_inbox.sql` | `admin_work_items` | 작업함 항목의 담당자·상태·우선순위·보류·메모·자동 표시, 버전 |
| `006_rewards_support.sql` | `stamp_adjustments` | 원장 보정 기록(멱등 키, 수정 불가) |
| | `reward_items`, `reward_stock_movements` | 리워드 상품(재고 0 이상), 재고 이동(멱등 키, 수정 불가) |
| | `reward_redemptions` | 교환(차감·환급 원장 행 고유, 계정+멱등 키 고유, 취소·반려일 때만 환급) |
| | `support_notes` | 문의 내부 메모(수정 불가) |
| | `disputes`, `dispute_events` | 분쟁(종결 시 결과 필수, 버전, 멱등 키), 이력(수정 불가) |
| `007_cms_settings.sql` | `cms_entries`, `cms_entry_versions` | 콘텐츠 초안·게시 스냅샷, 저장 버전(수정 불가) |
| | `platform_settings`, `platform_setting_versions` | 허용된 운영 설정 4개와 변경 이력(수정 불가) |
| `008_automation.sql` | `automation_rules`, `automation_runs` | 자동화 규칙 켜기·끄기와 버전, 실행 기록(수정 불가) |

리워드 잔액은 별도 열 없이 `stamp_ledger` 합계입니다. 교환은 차감 행, 취소·반려는 환급 행을 새로 씁니다. 적용된 마이그레이션은 체크섬으로 잠겨 있으므로 고치지 않고 새 파일을 추가합니다. [관리자 콘솔](ADMIN_PLATFORM.md)

## Phase 07 분석·리포트 스키마

| 마이그레이션 | 모델 | 용도 |
| --- | --- | --- |
| `009_analytics_reporting.sql` | 권한 5종 추가 | `analytics.read`, `analytics.export`, `cost.read`, `cost.manage`, `report.read`를 기존 역할에 부여 |
| | `campaign_cost_records` | 사업자 입력 캠페인 비용(정정은 음수 행, 수정 불가) |
| | `operational_cost_records`, `reward_budgets`, `reward_budget_versions` | 내부 리워드 운영 비용, 월 예산과 이력 |
| | `reward_items.unit_cost`, `reward_redemptions.unit_cost` | 내부 단가와 교환 시점 스냅샷 |
| | `generated_reports`, `report_renders`, `report_download_events` | 보고서 스냅샷, PDF 렌더, 다운로드 기록(모두 수정 불가) |
| | `analytics_export_events` | 분석 CSV 내보내기 기록(수정 불가) |

미리 계산한 KPI 테이블은 없다. [분석 데이터 모델](ANALYTICS_DATA_MODEL.md)

## 쓰기 경계와 조회 인덱스

- 검수는 신청→리뷰 순서로 잠그고, 승인 시 지갑까지 잠근다. `review:{review_id}`로 이중 지급을 막고 스티커 중복도 독립 제약으로 막는다. 정원은 캠페인 행 잠금으로 모든 선정과 정원 변경을 직렬화한다.
- 교환·교환 취소는 지갑→리워드 재고→교환 행 순서로 잠근 뒤 재고·누적 교환 수·잔액을 재검증한다. `refund:{redemption_id}`와 재고 이동 키로 취소 반복을 방지한다. 배송 시작 후 취소/회수는 정책 승인 및 담당자 처리로 보낸다.
- 주문과 결제·환불 갱신은 주문→결제 행 순서다. 원장 재작성 대신 보정 거래를 남긴다. 체크 제약으로 표현되지 않는 금액 합계·상태 전이는 서비스 트랜잭션과 제약 테스트로 검증한다.
- 인덱스 시작안은 `campaigns(publish_state,recruit_end,id)`, `campaigns(org_id,created_at,id)`, `applications(campaign_id,status,id)`, `applications(reviewer_id,created_at,id)`, `stamp_ledger(user_id,created_at,id)`, `orders(org_id,created_at,id)`, `outbox_events(status,next_attempt_at)`다. 사용량 근거로 전문/공간 색인을 추가한다.
- 운영 마이그레이션은 빈 DB에서 실행한다. 데모 키·예시 사용자·거래·리뷰·배송·원장 수입을 차단한다. 기존 SVG·스티커 정의 같은 콘텐츠는 버전 붙인 별도 관리 seed로 승인 반영할 수 있다.
