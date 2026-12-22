# 운영 API 계약 초안

일반 라우트 191개와 인증·웹훅 분기, 선택 분석·운영자 진단의 경로는 [Phase 11 인벤토리](PHASE_11_INVENTORY.md)와 [구현 보고서](PHASE_11_A_REPORT.md)에서 확인한다.

## Phase 10 시험 전용 API

아래 경로는 `/api/v1` 기준이다. 회원 쿠키, 같은 출처, 쓰기 요청의 JSON과 X-Stampy 헤더를 검증한다. 관리자 재무 경로는 최근 MFA와 해당 권한을 요구한다.

| 기본 경로 | 메서드와 상대 경로 | 조건 |
| --- | --- | --- |
| /business/commerce | GET catalog, POST quote | 미검증 조직도 조회와 예상 견적 가능 |
| /business/commerce | POST orders, orders/{id}/checkout, confirm, orders/{id}/publish | 검증된 조직 소유자, 캠페인·버전 검사 |
| /business/commerce | GET orders, orders/{id}, POST orders/{id}/cancel, recover, refunds, evidence | 본인 조직의 내역·미결제 취소·조회·환불 요청·증빙 상담. 마지막 세 동작도 orders/{id} 하위 |
| /admin/console/commerce | GET catalog, POST catalog, samples, policy | commerce.manage. samples는 로컬 test 전용 |
| /admin/console/commerce | GET orders, orders/{id}, finance | finance.read. 정산표·원가는 finance.reconcile과 finance.cost, 리워드 공통비는 cost.read 추가 |
| /admin/console/commerce | POST orders/{id}/refunds/{refundId}, orders/{id}/shortfall | refund.review, 금전 승인·재처리는 refund.execute 추가 |
| /admin/console/commerce | POST orders/{id}/recover, statements | finance.reconcile |
| /admin/console/commerce | POST orders/{id}/cost, orders/{id}/evidence | 각각 finance.cost, finance.read |
| /payments | POST webhook | [알림 정책](PAYMENT_WEBHOOK_POLICY.md)에 따른 비세션 거래 조회 단서 |

요청 예제는 `tests/auth-commerce.test.mjs`, 브라우저 요청은 `tests/auth-commerce-browser.test.mjs`에 있다. 아래 초기 설계의 조직 경로 및 201·202 응답은 Phase 10에 적용하지 않는다. 현재 시험 경로는 정상 요청에 HTTP 200과 상태를 반환한다. 주문 생성은 quote, amount, accept를 받고 confirm은 orderId, paymentKey, amount를 받는다. 유효성 오류는 422, 이전 상태와 충돌하면 409다. 결제 여부는 반환된 주문 최신 상태로 판단한다.

## Phase 09-C 검수·개인정보·정책

접두 경로는 `/api/v1`이며 아래 표는 회원 서버 기준이다. 변경은 같은 Origin, JSON과 `X-Stampy: 1`이 필요하다. 응답은 data 또는 error와 요청 ID이며 바이너리 응답은 예외다. 권한은 현재 세션에서 얻는다. 아래 :id, :org는 실제 리소스 ID로 치환한다. POST는 변경 또는 민감 검색을 뜻한다.

| 메서드와 경로 | 계약 |
|---|---|
| GET /business/verification | 소유 조직의 상태·version·revision·신청 버전·파일 목록·동의 안내와 공개 이력 |
| POST /business/verification/files | name, type, data(base64), purpose(certificate 또는 authority). 반환 id |
| POST /business/verification/files/:id/remove | 미첨부·보존 제외 파일 제거 |
| POST /business/verification/draft | version, type(individual 또는 company), number, name, representative, address, industry, category, contact, email, phone, authority, 선택 opened, files 배열. 승인 자료 변경 시 recheck=true |
| POST /business/verification/submit | version, consent=true, policy에 안내 버전. 기존 점유는 409 CLAIM |
| GET /business/entitlement | verified, canPurchase, paidPublication, canRunTest. [권리 계약](BUSINESS_VERIFICATION.md) |
| POST /evidence/:id/ticket, /evidence/:id/download | 빈 객체로 받은 token을 60초 내 교환. 성공 시 image/jpeg 첨부, 공개 URL 없음 |
| POST /admin/console/verification/search | 선택 조건 day, type, name, number, assignee, state, delayed. 번호와 상호를 URL에 넣지 않음 |
| GET /admin/console/verification/:org | 제출 차수, 조회 기록, 중복 후보, 처리 이력·증빙과 감사 기록 |
| POST /admin/console/verification/:org/decision | action, version, revision, reason. 승인 시 certificate, authority, duplicate를 true로 보내고 사전 증빙 열람 필요 |
| POST /admin/console/verification/:org/lookup | version, operation(status 또는 validate). 미설정은 503 |
| PATCH /admin/console/inbox/verification/:org | 기존 배정 API의 version, assigneeId, status 등. 원본 검수 상태와 별도 |
| GET /privacy, POST /privacy/requests | 본인 내역 조회, kind(access, correct, delete, export, question), message. 삭제·반출 요청은 current 필수 |
| POST /privacy/export | current로 재인증 후 본인 한정 JSON |
| GET /admin/console/privacy, POST /admin/console/privacy/:id | 요청·동의·접근 내역, version과 state(reviewing, answered, denied), response로 처리 |
| GET 또는 POST /admin/console/retention | 최신 규칙 목록. category, version, action(draft, approve, preview, hold, execute, retry). 실행은 미리보기 id, confirm=true 필요. [제약](PRIVACY_RETENTION_POLICY.md) |
| GET /policies | 로그인 없이 current와 history. 승인 전 초안 제외 |
| GET 또는 POST /admin/console/policies | 목록 또는 policy, version, action(draft, approve, publish). 초안은 title, body, reason, effective, impact 필요 |
| POST /admin/console/channels | channel, version, enabled, mission(experience 또는 none), guidance |
| GET /auth/status, POST /auth/reconsent | docs, 가입 버전 policy, user.requiredPolicies. 새 동의는 accepted=true와 versions 문서별 버전 맵 |
| POST /manage/campaigns/:id/state | approved 전이에 checks 내 benefit, eligibility, dates, mission, disclosure, compensation, industry, misleading, reuse 모두 true |
| POST /me/applications/:id/experience | 배송 체험 선정자만 shipping_info, reason, shipping(name, phone, address) 입력 가능. 권한 있는 관리자도 처리 가능 |
| POST /manage/applications/:id/shipping | 해당 조직 또는 권한 있는 운영자. reason은 delivery 또는 delivery_issue |
| POST /reviewer/usage/:id | 승인된 리뷰 작성자의 allowed, 허용 시 purpose, channel, expires, conditions. false는 철회 |

[실제 요청 예제](../tests/auth-compliance.test.mjs) · [브라우저 검증](../tests/auth-verification-browser.test.mjs) · [감사](PRIVACY_ACCESS_CONTROL.md)

## Phase 09-B 회원 API

공통 접두 경로는 /api/v1/auth다. 인증을 활성화한 서버에서는 모든 변경에 동일 Origin과 application/json, X-Stampy 값 1이 필요하다. 실패는 400 링크 오류, 401 세션·자격 오류, 403 역할·추가 인증·소속 오류, 404 비공개 자원, 409 중복, 422 형식, 429 횟수 제한, 503 공급자 차단 등으로 구분한다.

| 메서드 | 경로 이름 | 계약 |
|---|---|---|
| GET | status | user, policy, providers 및 가입 대기 공급자 |
| POST | signup | email, password, confirm, role, service, privacy, marketing, version과 선택 social |
| POST | verify, resend, forgot, reset | email 기본. verify에 token과 password, reset에 token과 새 password·confirm 추가 |
| POST | login, logout, logout-all | 로그인 시 email, password와 운영자 화면의 admin 플래그. 실제 역할은 서버가 조회 |
| POST | social | provider, 연결 시 link와 password. 승인 URL 반환 |
| GET | callback/kakao, callback/naver | state, code 또는 거절 결과. 내부 경로로 303 |
| POST | onboard, team, join, switch | nickname과 유형별 프로필, 초대 email, 수락 token·nickname, 전환 organization |
| GET | account, impact | 내 설정·세션 관리 ID·정책 이력, 탈퇴 검토 항목 |
| POST | revoke, preferences | 본인 세션 id, notifications와 marketing |
| POST | email, change, password, unlink, withdraw | current와 각각 새 email, 확인 token, password·confirm, provider, confirm 참값 |
| POST | admin-invite, admin-accept | 초대에는 email·role 및 최근 MFA, 수락에는 token·nickname·password·confirm |
| POST | mfa-enroll, mfa, suspend | 미등록 관리자에게 설정 키 1회 전달, code 검증, 최고 관리자가 대상 id와 reason으로 정지 |

기존 /api/v1/me와 서비스 경로는 서버가 만든 actor를 받는다. /api/v1/dev는 인증 실습·호스팅에서 404다. 아래 개발 세션 설명은 기존 개발 모드에만 해당한다.

## Phase 02 구현 API

Node 서버의 실제 경로는 모두 `/api/v1` 아래다. 성공 응답은 `{data}`, 오류는 `{error:{code,message,fields},requestId}`다. 변경 API는 동일 출처 JSON과 발급된 개발 세션을 사용한다. 개발 계정 선택과 종료에는 이전 토큰을 폐기한다. 크로스 조직 및 다른 리뷰어 객체는 조회·변경할 수 없다.

| 사용처 | 구현 경로 |
| --- | --- |
| 상태·테스트 계정 | GET `/health`, `/dev/identities`, `/me`, `/meta`; POST `/dev/session`, `/dev/logout` |
| 탐색·신청 | GET `/campaigns`, `/campaigns/:id`; POST `/campaigns/:id/applications` |
| 내 활동 | GET `/me/activity`, `/me/notifications`; POST `/me/applications/:id/{cancel,experience,review}`, `/me/notifications/:id/read` |
| 운영/사업자 | GET·POST `/manage/campaigns`; GET·PATCH `/manage/campaigns/:id`; POST `/manage/campaigns/:id/{state,selection}`, `/manage/applications/:id/{note,experience}`; GET `/manage/campaigns/:id/report` |
| 운영 전용 | GET `/admin/overview`; POST `/admin/reviews/:id/decision`, `/admin/stamps/adjust` |

목록 파라미터는 `q,kind,category,state,channel,region,window,sort,lat,lng`이고 상세는 UUID다. `category`는 키 하나 또는 쉼표 목록(`cafe,restaurant,food`)을 받는다(Phase 08: 홈의 섬 하나가 서버 카테고리 여러 개를 묶기 때문). 공백·빈 키는 무시하고, 모르는 키는 아무것도 맞지 않는다. 하나만 보내던 기존 호출은 그대로 동작한다. 개발 목록은 결과 배열을 반환한다. 상용 커서·별도 지도 매장 검증 및 운영 리소스 예산은 아래 목표 계약에 속한다. [서버 라우트](../server/http.mjs)

## Phase 03 로컬 API

아래 경로의 공통 접두어는 `/api/v1`입니다. 변경 요청은 기존 JSON·동일 출처 규칙을 따릅니다. 일반 형식은 `{data}`입니다. CSV 응답은 같은 구조의 `{filename,csv}`를 브라우저에서 파일로 저장합니다.

| 경로 | 메서드 및 역할 |
| --- | --- |
| `/services/products`, `/services/estimate`, `/services/inquiries` | 공개 GET 상품, POST 계산·상담 |
| `/business/directory/{brands,venues}` 및 `/:id` | 사업자 GET·POST 목록/등록, PATCH 항목 |
| `/business/campaigns` 및 `/:id` | 사업자 GET 목록·상세, POST 등록, PATCH 편집. 운영자는 상세 GET 사용 |
| `/business/campaigns/:id/{submit,clone,candidates}` | 사업자 POST 검토, 복제, 후보 제출 |
| `/business/applicants/:id/bookmark` | 사업자 POST 관심 표시 |
| `/business/campaigns/:id/content-export`, `/business/reports/:id?format=csv` | 사업자·운영자 GET CSV. 보고서에서 쿼리 생략 시 집계 JSON |
| `/business/notifications`, `/business/inquiries`, `/business/settings` | 사업자 GET, 문의 POST, 설정 PATCH. 알림 읽음은 기존 `/me/notifications/:id/read` 사용 |
| `/admin/business-directory`, `/admin/business-venues/:id/verification` | 운영자 GET 디렉터리, POST 검증 |
| `/admin/service-products`, `/admin/service-products/:id`, `/admin/service-products/:id/versions` | 운영자 GET 목록과 이력, PATCH 구성 |
| `/admin/business-inquiries`, `/admin/business-inquiries/:id/reply` | 운영자 GET 문의, POST 상태·답변 |

목록은 `q`, `state`, `brand_id`, `venue_id`를 사용하며, 신청과 콘텐츠는 `q`, `status`, `channel`, `history`, `review`로 필터링합니다. 다른 조직 항목은 404, 역할 위반은 403, 이전 버전 쓰기는 409, 검증 실패는 422를 반환합니다. 기존 `/manage/campaigns/:id/selection`의 최종 선정과 `shipping_info`는 운영자 전용입니다. [권한](BUSINESS_PERMISSIONS.md)

## Phase 04 로컬 API

| 경로 | 메서드와 역할 |
| --- | --- |
| `/reviewer/profile` | 본인 GET·PATCH |
| `/reviewer/dashboard`, `/reviewer/calendar`, `/reviewer/recommendations` | 본인 GET 활동·등급·업적·일정·추천 |
| `/reviewer/bookmarks`, `/reviewer/bookmarks/:campaign` | 본인 GET·POST 찜 조회 및 저장·취소 |
| `/reviewer/applications/:id`, `/reviewer/applications/:id/draft`, `/reviewer/applications/:id/visit` | 본인 GET 상세, PATCH 초안, POST 방문 희망 |
| `/reviewer/inbox`, `/reviewer/inbox/read-all`, `/reviewer/inbox/preferences` | 본인 GET 알림, POST 일괄 읽음, PATCH 수신 설정 |
| `/reviewer/support`, `/reviewer/support/:id/reply` | 본인 GET·POST 문의, 추가 답변 POST |
| `/admin/reviewer-directory`, `/admin/reviewer-policy`, `/admin/reviewer-support` | 운영자 GET 활동·정책·지원 |
| `/admin/reviewer-policy/:group/:id`, `/admin/reviewers/:id/restriction`, `/admin/reviewer-applications/:id/exception` | 운영자 PATCH 정책·제한·예외 |
| `/admin/reviewer-support/:id/reply`, `/admin/reviewer-announcements` | 운영자 POST 문의 처리와 공지 |

기존 `/campaigns`에 `day`, `minStamps`, `eligibility`, `sticker` 필터를 추가했습니다. 본인의 신청·일정·초안·문의 ID는 세션으로 범위를 확인합니다. 공개 동의 프로필은 해당 캠페인의 운영 범위에서만 제공합니다. 기존 리뷰 제출 및 운영자 검수 API를 계속 사용합니다.

## Phase 06 관리자 콘솔 API

모든 경로는 `/api/v1` 아래이며, 괄호 안 권한이 없으면 403 `PERMISSION_DENIED`입니다. 버전 충돌은 409 `VERSION_CONFLICT`입니다.

| 경로 | 메서드와 권한 |
| --- | --- |
| `/admin/console/session`, `/admin/console/dashboard?period=7d\|30d\|90d\|all` | GET (`dashboard.read`) |
| `/admin/console/inbox`, `/admin/console/inbox/assignees` | GET (`inbox.read`) |
| `/admin/console/inbox/:kind/:target` | PATCH (`inbox.assign` + 종류 권한) |
| `/admin/console/stamps`, `/admin/console/stamps/:account` | GET (`stamp.read`) |
| `/admin/console/stamps/adjust` | POST (`stamp.adjust`, 멱등 키) |
| `/admin/console/rewards` | GET (`reward.read`), POST (`reward.manage`) |
| `/admin/console/rewards/:id` | PATCH (`reward.manage`) |
| `/admin/console/rewards/:id/stock` | GET (`reward.read`), POST (`reward.inventory`, 멱등 키) |
| `/admin/console/redemptions/:id/fulfilled\|rejected` | POST (`reward.fulfill`) |
| `/admin/console/support`, `/admin/console/support/:kind/:id` | GET (`support.read`) |
| `/admin/console/support/:kind/:id/notes` | POST (`support.reply`) |
| `/admin/console/disputes`, `/admin/console/disputes/:id` | GET (`dispute.read`) |
| `/admin/console/disputes` | POST (`dispute.manage`, 멱등 키) |
| `/admin/console/disputes/:id/events` | POST (`dispute.manage`, 종결은 `dispute.resolve`) |
| `/admin/console/content`, `/admin/console/content/:id` | GET (`cms.read`), POST·PATCH (`cms.edit`) |
| `/admin/console/content/:id/publish\|unpublish\|archive` | POST (`cms.publish`) |
| `/admin/console/settings`, `/admin/console/settings/:key/history` | GET (`settings.read`) |
| `/admin/console/settings/:key` | PATCH (`settings.manage`) |
| `/admin/console/admins` | GET (`admin.permission.read`) |
| `/admin/console/admins/:id/roles` | POST (`admin.permission.manage`) |
| `/admin/console/audit`, `/admin/console/audit/export` | GET (`audit.read`, `audit.export`) |
| `/admin/console/automation` | GET (`automation.read`) |
| `/admin/console/automation/run` | POST (`automation.run`) |
| `/admin/console/automation/:id` | PATCH (`automation.manage`) |
| `/content?kind=&audience=` | GET 공개, 게시 스냅샷만 |
| `/reviewer/rewards`, `/reviewer/redemptions` | 리뷰어 GET |
| `/reviewer/rewards/:id/redeem`, `/reviewer/redemptions/:id/cancel` | 리뷰어 POST (교환은 멱등 키 필요, `expectedCost`가 현재 가격과 다르면 409) |

기존 `/admin/*`, `/manage/*`, `/business/*` 경로도 관리자가 부를 때 `server/admin-permissions.mjs`의 매핑 권한을 검사합니다. 자세한 규칙은 [권한 모델](ADMIN_PERMISSION_MODEL.md)에 있습니다.

## 운영 목표 API

기본 경로 `/api/v1`. JSON의 단건은 `{data: object}`, 목록은 `{data: [], nextCursor: string|null}`로 반환한다. 커서는 서버가 정렬 키와 마지막 ID를 포함해 발급하며 임의 조작은 거부한다. 기본 20건, 최대 100건은 초기 설계값이다. UTC ISO 8601과 KRW 정수만 사용하고 서버에서 요청·응답 DTO를 검증한다. 다중 필드 오류는 기존 `ApiError` 구조를 유지한다.

```json
{"error":{"code":"QUOTA_FULL","message":"선정 인원이 가득 찼어요.","fields":{}},"requestId":"..."}
```

400 형식 오류, 401 세션 없음/만료, 403 권한, 404 비공개·미존재, 409 중복·상태·버전 충돌, 422 입력 제약, 429 요청 제한, 503 일시 장애. 429/503에는 가능한 경우 Retry-After를 제공한다. `Idempotency-Key` 동일 키·다른 요청 해시는 409. 비공개 응답은 `Cache-Control: no-store`. 권한 분류는 [인증 계획](AUTH_PLAN.md)을 따른다.

| 범위 | 메서드와 경로 | 계약 |
| --- | --- | --- |
| 인증 | POST `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/verify`, `/auth/password/reset-request`, `/auth/password/reset`; GET `/me`, `/auth/csrf` | 서버 세션. `/me`는 본인·현재 조직과 권한 요약 |
| 공개 | GET `/campaigns`, `/campaigns/:slug`, `/venues`, `/rewards`, `/rewards/:slug`, `/service-products` | 검색·분류·정렬 조건 허용목록. `/venues`는 공개 검증 매장과 활성 캠페인, 지역·bbox·유형 필터. 상품은 활성 버전만 |
| 문의 | POST `/brand-inquiries` | 동의·입력 검증·중복 방지·요청 제한. 수신 기록 확인 |
| 리뷰어 | GET/PATCH `/me/profile`; GET `/me/dashboard`, `/me/applications`, `/me/reviews` | 본인 스코프. 마이페이지는 필요한 집계만 |
| 신청 | POST `/campaigns/:id/applications`; POST `/me/applications/:id/cancel` | 채널·URL·신청서, 마감·중복·상태 확인 |
| 리뷰 | POST `/me/applications/:id/review-submissions` | HTTPS URL, 제공 표기/체험 확인과 미션 버전, 수정 요청만 재제출 |
| 리워드 | GET `/me/stamps`, `/me/stamps/ledger`, `/me/stickers`, `/me/redemptions`; POST `/rewards/:id/redemptions`, `/me/redemptions/:id/cancel`; POST `/me/seen` | 배송 입력은 교환 요청에만. 서버 거래 결과, 잔액·재고·한도 검증 |
| 조직 | POST `/organizations`; GET `/organizations/:orgId/dashboard`; GET/POST `/organizations/:orgId/verification`; POST `/organizations/:orgId/invitations`; POST `/organization-invitations/accept` | 사업자 파일 목적 지정, 조직 멤버 범위 |
| 주문 | POST `/organizations/:orgId/orders`; GET `/organizations/:orgId/orders`, `/organizations/:orgId/orders/:id`; POST `/organizations/:orgId/orders/:id/checkout`, `/organizations/:orgId/orders/:id/refund-requests` | 상품 버전·수량으로 주문, 완료 상태 조회. 구매 권리·가격은 서버 결정 |
| PG | POST `/payments/:provider/confirm`, `/webhooks/:provider` | 브라우저 승인 요청은 로그인·주문 소유권 확인. 웹훅은 원문 검증, 큐 적재 |
| 사업자 캠페인 | POST/GET `/organizations/:orgId/campaigns`; GET/PATCH `/organizations/:orgId/campaigns/:id`; POST `.../:id/submit`; GET `.../:id/applications`; POST `.../:id/applications/:applicationId/decision`, `.../:id/schedules`; GET `.../:id/report`; POST `/organizations/:orgId/venues` | 위임 역할과 캠페인 상태를 검증. 정원·승인된 구매 권리·동시 수정 확인. 보고서 공개 버전 |
| 알림·추천 | GET `/me/notifications`, `/me/schedules`, `/me/grade`, `/me/recommendations`; PATCH `/me/notification-preferences`; POST `/me/notifications/:id/read` | 본인만. 추천 사유, 종료/신청 완료 캠페인 제외 |
| 운영 | GET `/admin/{business-verifications,campaigns,reviews,orders,redemptions,brand-inquiries,audit,reconciliation}`; POST `/admin/business-verifications/:id/decision`, `/admin/campaigns/:id/decision`, `/admin/venues/:id/verification`, `/admin/venues/:id/map-approval`, `/admin/reviews/:id/decision`, `/admin/refunds/:id/decision`, `/admin/redemptions/:id/transition`, `/admin/rewards/:id/stock-adjustments`, `/admin/service-products`, `/admin/service-products/:id/versions`, `/admin/campaigns/:id/report-publications`; PATCH `/admin/brand-inquiries/:id` | 운영 권한별 큐, 조치 사유와 감사 기록. 결제 정산 조회·정정은 담당 권한만 |
| 파일 | POST `/files/upload-intents`; POST `/files/:id/complete`; GET `/files/:id/access` | 인증·목적·사이즈를 확인한 단기 서명. 검증된 파일만 업무에 연결 |

POST 쓰기는 동일 결과 재현이 필요한 경우 멱등키를 요구한다. 주문·결제·환불·교환은 특히 필수다. 주문은 201과 서버 금액/주문 참조를 반환하고, PG 결과가 불확실하면 202와 조회 경로를 반환한다. 상태 전이 PATCH와 운영 명령은 `version` 검증 후 최신 상태를 다시 반환한다. 목록·상세에서 소유자 ID나 가격·원장 직접 변경 입력을 정의하지 않는다.

## Phase 07 개발 서버 분석 API (구현됨)

| 영역 | 경로 | 비고 |
| --- | --- | --- |
| 사업자 분석 | GET `/business/analytics`, `/business/analytics/campaigns/:id`, `/business/analytics/compare?ids=`, `/business/analytics/export?dataset=`; POST `/business/campaigns/:id/costs` | 자기 조직만. 다른 조직 id는 404 |
| 결과 보고서 | GET/POST `/business/report-files`; GET `/business/report-files/:id`, `/:id/pdf`, `/:id/csv` | 스냅샷, PDF(`application/pdf`), CSV(`text/csv`), 다운로드 기록·한도 |
| 리뷰어 분석 | GET `/reviewer/analytics`, `/reviewer/analytics/export?type=` | 본인 기록만 |
| 운영자 분석 | GET `/admin/console/analytics`, `/admin/console/analytics/export`, `/admin/console/reports`; POST `/admin/console/costs`; PATCH `/admin/console/budgets/:month` | `analytics.*`, `cost.*`, `report.read` |

응답은 `{data}`이며 파일 응답만 예외다. 오류 코드: `RATE_LIMITED`(429), `PDF_UNAVAILABLE`(503), `CAMPAIGN_NOT_COMPLETED`(422), `VALIDATION`(422). [분석 플랫폼](ANALYTICS_PLATFORM.md)

## 대표 쓰기 요청

| 명령 | 입력 | 성공 응답의 핵심 필드 |
| --- | --- | --- |
| 주문 생성 | `{productVersionId, quantity}` | `{id, orderRef, amount, currency, status, expiresAt}` |
| 결제 승인 | `{orderId, providerPaymentKey, providerOrderId, amount}` | `{orderId, paymentStatus, orderStatus}`. 입력 금액은 서버 주문과 대조용 |
| 신청자 결정 | `{decision, version, reason?}` | `{id, status, version}` |
| 리뷰 검수 | `{submissionVersion, decision, criteria, note}` | `{reviewId, status, awardStatus}` |
| 상품 교환 | `{shipping:{name,phone,zip,address1,address2,memo}}` | `{id, status, cost, balance}` |

## 프론트 전환 작업

1. `app/api/types.ts`의 재사용 가능한 DTO를 추리고 실제 세션, 조직, 주문, 페이지 응답 DTO를 추가한다. 데모 상태 타입은 분리한다.
2. API 인터페이스와 데모/HTTP 어댑터를 두고 데모 빌드에서만 `demo.ts`를 포함한다. 계약 테스트를 둘 다 실행하되 서버만 권한과 원자성을 검증한다.
3. `useDemo`·`useDemoState` 및 동기 selector를 로그인, 홈·레이아웃, 목록·지도, 마이페이지, 운영 콘솔 순으로 리소스별 읽기 훅으로 바꾼다. `useAsync`의 전역 상태 구독은 쿼리 키와 변이 후 무효화로 전환한다. 세션 전환 시 캐시를 초기화하고 늦게 도착한 요청은 무시한다.
4. `useAction`의 대기/오류 경험을 유지하고 서버 확인 후에만 성공 토스트·잔액·신청 상태를 갱신한다. 처리 중 결제는 서버 상태를 다시 조회한다. 서버 장애에서 데모 데이터로 자동 대체하지 않는다.
