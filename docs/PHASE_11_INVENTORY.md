# Phase 11 실행 경로와 데이터 인벤토리

2026-12-13. 021 이관을 마친 회원 실습 DB의 pg_tables, Node가 등록한 라우트 목록, 화면 메뉴와 빌드 분기를 대조했다. 이 목록은 IMPLEMENTED 범위다. 시험한 시나리오와 제한은 [내부 검수](PHASE_11_B_REPORT.md)에 구분했다. 정규식 한 줄은 여러 URL과 동작을 포함할 수 있다.

## 화면

- 공개 /, /about, /how-it-works, /explore, /experiences, /experiences/:id, /brands, /products, /guides, /guides/:slug, /places/:id, /partners/:id, /regions/:region, /categories/:code, /faq, /policies
- 인증 /signup /login /admin-login /confirm /forgot /onboarding /account 와 /checkout/success /checkout/fail
- 리뷰어 /my /my/experiences /my/calendar /my/bookmarks /my/stickerbook /rewards /my/redemptions /my/stats /my/notifications /my/profile /my/support /my/experiences/:id /my/stamps /rewards/:id
- 브랜드 /business 아래 campaigns, campaigns/new, campaigns/:id, applicants, reviews, reports, analytics, brands, venues, notifications, services, inquiries, settings, verification, shop, orders. 세부 탭과 주문은 쿼리로 선택한다.
- 관리자 /admin/marketing /admin/operations /admin/orders /admin/finance /admin/commerce /admin/verification /admin/privacy /admin/retention /admin/policies /admin /admin/inbox /admin/analytics /admin/campaigns /admin/reviewers /admin/business /admin/rewards /admin/support /admin/content /admin/settings /admin/permissions /admin/audit /admin/automation
- 개발 /STAMPY/ 아래 styleguide, campaign-ops와 로컬 작업 화면. Pages의 데모 계정 및 정적 상세는 운영 데이터에서 제외한다. HTML 경로 패턴이 권한을 부여하지 않는다.

## API 등록표

/api/v1 기준 일반 라우트 191개. GET 89, POST 85, PATCH 17. session은 요청자 확인 후 작업별 역할·조직·소유권·권한을 적용한다. public 표시는 공통 세션 필수 옵션이 없다는 뜻이다. 배포 모드와 서비스 설정이 추가로 적용된다. dev는 hosted에서 404, tracking은 인증 서비스가 구성된 실습에서만 수집한다.

직접 분기하는 별도 경로는 다음과 같다.

- GET /auth/status, /auth/account, /auth/impact, /auth/callback/kakao, /auth/callback/naver
- POST /auth/ 아래 signup admin-accept login resend forgot verify reset social mfa-enroll mfa reconsent onboard join revoke admin-invite suspend password team switch preferences email change unlink withdraw logout logout-all
- POST /payments/webhook. 서버가 PG 조회로 확인한다.
- HTML과 정적 파일 외부에 /robots.txt와 /sitemap.xml이 있다.

```text
GET ^/admin/business-directory$ session
GET ^/admin/business-inquiries$ session
GET ^/admin/console/admins$ session admin.permission.read
GET ^/admin/console/analytics$ session analytics.read
GET ^/admin/console/analytics/export$ session analytics.export
GET ^/admin/console/audit$ session audit.read
GET ^/admin/console/audit/export$ session audit.export
GET ^/admin/console/automation$ session automation.read
GET ^/admin/console/commerce/catalog$ session commerce.manage
GET ^/admin/console/commerce/finance$ session finance.read
GET ^/admin/console/commerce/orders(?:/([^/]+))?$ session finance.read
GET ^/admin/console/content$ session cms.read
GET ^/admin/console/content/([^/]+)$ session cms.read
GET ^/admin/console/dashboard$ session dashboard.read
GET ^/admin/console/disputes$ session dispute.read
GET ^/admin/console/disputes/([^/]+)$ session dispute.read
GET ^/admin/console/inbox$ session inbox.read
GET ^/admin/console/inbox/assignees$ session inbox.read
GET ^/admin/console/marketing$ session analytics.read
GET ^/admin/console/operations$ session settings.read
GET ^/admin/console/policies$ session policy.manage
GET ^/admin/console/privacy$ session privacy.manage
GET ^/admin/console/reports$ session report.read
GET ^/admin/console/retention$ session retention.manage
GET ^/admin/console/rewards$ session reward.read
GET ^/admin/console/rewards/([a-z0-9-]+)/stock$ session reward.read
GET ^/admin/console/session$ session dashboard.read
GET ^/admin/console/settings$ session settings.read
GET ^/admin/console/settings/([a-z_.]+)/history$ session settings.read
GET ^/admin/console/stamps$ session stamp.read
GET ^/admin/console/stamps/([a-z0-9-]+)$ session stamp.read
GET ^/admin/console/support$ session support.read
GET ^/admin/console/support/(reviewer_case|business_inquiry)/([^/]+)$ session support.read
GET ^/admin/console/verification/([^/]+)$ session verification.review
GET ^/admin/overview$ session
GET ^/admin/reviewer-directory$ session
GET ^/admin/reviewer-policy$ session
GET ^/admin/reviewer-support$ session
GET ^/admin/service-products$ session
GET ^/admin/service-products/([^/]+)/versions$ session
GET ^/business/analytics$ session
GET ^/business/analytics/campaigns/([^/]+)$ session
GET ^/business/analytics/compare$ session
GET ^/business/analytics/export$ session
GET ^/business/campaigns$ session
GET ^/business/campaigns/([^/]+)$ session
GET ^/business/campaigns/([^/]+)/content-export$ session
GET ^/business/commerce/catalog$ session
GET ^/business/commerce/orders(?:/([^/]+))?$ session
GET ^/business/directory/(brands|venues)$ session
GET ^/business/entitlement$ session
GET ^/business/inquiries$ session
GET ^/business/notifications$ session
GET ^/business/report-files$ session
GET ^/business/report-files/([^/]+)$ session
GET ^/business/report-files/([^/]+)/csv$ session
GET ^/business/report-files/([^/]+)/pdf$ session
GET ^/business/reports/([^/]+)$ session
GET ^/business/settings$ session
GET ^/business/verification$ session
GET ^/campaigns$ public
GET ^/campaigns/([^/]+)$ public
GET ^/content$ public
GET ^/dev/admin-identities$ public
GET ^/dev/identities$ public
GET ^/health$ public
GET ^/manage/campaigns$ session
GET ^/manage/campaigns/([^/]+)$ session
GET ^/manage/campaigns/([^/]+)/report$ session
GET ^/me$ session
GET ^/me/activity$ session
GET ^/me/notifications$ session
GET ^/meta$ session
GET ^/policies$ public
GET ^/privacy$ session
GET ^/reviewer/analytics$ session
GET ^/reviewer/analytics/export$ session
GET ^/reviewer/applications/([^/]+)$ session
GET ^/reviewer/bookmarks$ session
GET ^/reviewer/calendar$ session
GET ^/reviewer/dashboard$ session
GET ^/reviewer/inbox$ session
GET ^/reviewer/profile$ session
GET ^/reviewer/recommendations$ session
GET ^/reviewer/redemptions$ session
GET ^/reviewer/rewards$ session
GET ^/reviewer/support$ session
GET ^/services/products$ public
GET ^/tracking$ public
PATCH ^/admin/console/automation/([a-z0-9-]+)$ session automation.manage
PATCH ^/admin/console/budgets/([^/]+)$ session cost.manage
PATCH ^/admin/console/content/([^/]+)$ session cms.edit
PATCH ^/admin/console/inbox/([a-z_]+)/([^/]+)$ session inbox.assign
PATCH ^/admin/console/rewards/([a-z0-9-]+)$ session reward.manage
PATCH ^/admin/console/settings/([a-z_.]+)$ session settings.manage
PATCH ^/admin/reviewer-applications/([^/]+)/exception$ session
PATCH ^/admin/reviewer-policy/(recommendation|levels|achievements)/([a-z0-9-]+)$ session
PATCH ^/admin/reviewers/([a-z0-9-]+)/restriction$ session
PATCH ^/admin/service-products/([^/]+)$ session
PATCH ^/business/campaigns/([^/]+)$ session
PATCH ^/business/directory/(brands|venues)/([^/]+)$ session
PATCH ^/business/settings$ session
PATCH ^/manage/campaigns/([^/]+)$ session
PATCH ^/reviewer/applications/([^/]+)/draft$ session
PATCH ^/reviewer/inbox/preferences$ session
PATCH ^/reviewer/profile$ session
POST ^/admin/business-inquiries/([^/]+)/reply$ session
POST ^/admin/business-venues/([^/]+)/verification$ session
POST ^/admin/console/admins/([a-z0-9-]+)/roles$ session admin.permission.manage
POST ^/admin/console/automation/run$ session automation.run
POST ^/admin/console/channels$ session policy.publish
POST ^/admin/console/commerce/catalog$ session commerce.manage
POST ^/admin/console/commerce/orders/([^/]+)/cost$ session finance.cost
POST ^/admin/console/commerce/orders/([^/]+)/evidence$ session finance.read
POST ^/admin/console/commerce/orders/([^/]+)/recover$ session finance.reconcile
POST ^/admin/console/commerce/orders/([^/]+)/refunds/([^/]+)$ session refund.review
POST ^/admin/console/commerce/orders/([^/]+)/shortfall$ session refund.review
POST ^/admin/console/commerce/policy$ session commerce.manage
POST ^/admin/console/commerce/samples$ session commerce.manage
POST ^/admin/console/commerce/statements$ session finance.reconcile
POST ^/admin/console/content$ session cms.edit
POST ^/admin/console/content/([^/]+)/(publish|unpublish|archive)$ session cms.publish
POST ^/admin/console/costs$ session cost.manage
POST ^/admin/console/disputes$ session dispute.manage
POST ^/admin/console/disputes/([^/]+)/events$ session dispute.manage
POST ^/admin/console/policies$ session policy.manage
POST ^/admin/console/privacy/([^/]+)$ session privacy.manage
POST ^/admin/console/redemptions/([^/]+)/(fulfilled|rejected)$ session reward.fulfill
POST ^/admin/console/retention$ session retention.manage
POST ^/admin/console/rewards$ session reward.manage
POST ^/admin/console/rewards/([a-z0-9-]+)/stock$ session reward.inventory
POST ^/admin/console/stamps/adjust$ session stamp.adjust
POST ^/admin/console/support/(reviewer_case|business_inquiry)/([^/]+)/notes$ session support.reply
POST ^/admin/console/verification/([^/]+)/decision$ session verification.review
POST ^/admin/console/verification/([^/]+)/lookup$ session verification.review
POST ^/admin/console/verification/search$ session verification.review
POST ^/admin/reviewer-announcements$ session
POST ^/admin/reviewer-support/([^/]+)/reply$ session
POST ^/admin/reviews/([^/]+)/decision$ session
POST ^/admin/stamps/adjust$ session
POST ^/business/applicants/([^/]+)/bookmark$ session
POST ^/business/campaigns$ session
POST ^/business/campaigns/([^/]+)/candidates$ session
POST ^/business/campaigns/([^/]+)/clone$ session
POST ^/business/campaigns/([^/]+)/costs$ session
POST ^/business/campaigns/([^/]+)/submit$ session
POST ^/business/commerce/confirm$ session
POST ^/business/commerce/orders$ session
POST ^/business/commerce/orders/([^/]+)/cancel$ session
POST ^/business/commerce/orders/([^/]+)/checkout$ session
POST ^/business/commerce/orders/([^/]+)/evidence$ session
POST ^/business/commerce/orders/([^/]+)/publish$ session
POST ^/business/commerce/orders/([^/]+)/recover$ session
POST ^/business/commerce/orders/([^/]+)/refunds$ session
POST ^/business/commerce/quote$ session
POST ^/business/directory/(brands|venues)$ session
POST ^/business/inquiries$ session
POST ^/business/report-files$ session
POST ^/business/verification/draft$ session
POST ^/business/verification/files$ session
POST ^/business/verification/files/([^/]+)/remove$ session
POST ^/business/verification/submit$ session
POST ^/campaigns/([^/]+)/applications$ session
POST ^/dev/logout$ public
POST ^/dev/session$ public
POST ^/evidence/([^/]+)/download$ session
POST ^/evidence/([^/]+)/ticket$ session
POST ^/manage/applications/([^/]+)/experience$ session
POST ^/manage/applications/([^/]+)/note$ session
POST ^/manage/applications/([^/]+)/shipping$ session campaign.operate
POST ^/manage/campaigns$ session
POST ^/manage/campaigns/([^/]+)/selection$ session
POST ^/manage/campaigns/([^/]+)/state$ session
POST ^/me/applications/([^/]+)/cancel$ session
POST ^/me/applications/([^/]+)/experience$ session
POST ^/me/applications/([^/]+)/review$ session
POST ^/me/notifications/([^/]+)/read$ session
POST ^/privacy/export$ session
POST ^/privacy/requests$ session
POST ^/reviewer/applications/([^/]+)/visit$ session
POST ^/reviewer/bookmarks/([^/]+)$ session
POST ^/reviewer/inbox/read-all$ session
POST ^/reviewer/redemptions/([^/]+)/cancel$ session
POST ^/reviewer/rewards/([a-z0-9-]+)/redeem$ session
POST ^/reviewer/support$ session
POST ^/reviewer/support/([^/]+)/reply$ session
POST ^/reviewer/usage/([^/]+)$ session
POST ^/services/estimate$ public
POST ^/services/inquiries$ public
POST ^/tracking$ public
POST ^/tracking/events$ public
```

## 이관

```text
001_campaign_core.sql
002_business_platform.sql
003_reviewer_experience.sql
004_admin_permissions.sql
005_admin_work_inbox.sql
006_rewards_support.sql
007_cms_settings.sql
008_automation.sql
009_analytics_reporting.sql
010_jobs.sql
011_environment.sql
012_identity.sql
013_compliance.sql
014_compliance_history.sql
015_commerce_catalog.sql
016_campaign_orders.sql
017_refunds.sql
018_finance.sql
019_discovery.sql
020_measurement.sql
021_ledger_guard.sql
```

## 실제 테이블 107개

```text
account_roles accounts admin_role_assignments admin_roles
admin_work_items analytics_export_events applications audit_events
auth_limits auth_links automation_rules automation_runs
background_jobs brands business_candidates business_inquiries
business_inquiry_replies business_settings campaign_bookmarks campaign_cost_records
campaign_terms campaigns channel_rules cms_entries
cms_entry_versions commerce_quotes commerce_versions consent_events
coupon_claims dev_sessions dispute_events disputes
email_outbox evidence_tickets generated_reports identity_runtime
login_sessions measurement_events measurement_sessions members
memberships notifications oauth_flows operational_cost_records
operations organization_checks organizations pg_inbox
platform_setting_versions platform_settings policy_versions privacy_requests
private_evidence report_download_events report_renders retention_rules
retention_runs review_decisions review_submissions reviewer_achievement_definitions
reviewer_achievements reviewer_activity_exceptions reviewer_case_replies reviewer_cases
reviewer_current_level reviewer_level_history reviewer_levels reviewer_policy
reviewer_profiles reviewer_review_drafts reviews reward_budget_versions
reward_budgets reward_items reward_redemptions reward_stock_movements
runtime_environment sale_alerts sale_costs sale_events
sale_evidence sale_orders sale_payments sale_refunds
sale_rights sale_statements schema_migrations sensitive_access
service_product_versions service_products simulated_pg social_identities
stamp_adjustments stamp_ledger stamp_wallets sticker_defs
support_notes usage_events user_stickers venues
verification_cases verification_claims verification_history verification_lookups
verification_versions worker_alerts worker_pulse
```
