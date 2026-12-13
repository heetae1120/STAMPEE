# 관리자 권한 모델

## 09-C 권한 추가

013에서 SUPER_ADMIN에 verification.review, evidence.read, privacy.manage, retention.manage, policy.manage, policy.publish를 추가했다. OPERATIONS_MANAGER는 인증 검수와 증빙 열람, CONTENT_MANAGER는 문서 초안만 추가된다. 매장 노출을 다루는 business.verify와 구분한다. 최근 인증 및 민감 로그 조건은 [접근 통제](PRIVACY_ACCESS_CONTROL.md)를 참조한다.

## 구조

계정의 기본 역할(`account_roles`: reviewer·business·admin)은 그대로 두고, admin 계정에 세분 역할을 하나 이상 배정합니다(`admin_role_assignments`). 역할은 권한 키 배열을 가집니다(`admin_roles`). 계정의 권한은 배정된 역할 권한의 합집합입니다.

- 권한은 세션에 저장하지 않고 요청마다 DB에서 읽습니다. 회수하면 다음 요청부터 바로 막힙니다.
- HTTP 계층이 `/admin/*`, `/manage/*`, `/business/*` 요청을 검사합니다. 콘솔 라우트는 등록할 때 권한을 지정하고, 기존 라우트는 `legacyPermission(method, path)` 표로 매핑합니다. 매핑이 없는 경로는 관리자도 403입니다(기본 거부).
- 역할이 하나도 없는 admin 계정은 어디에도 접근할 수 없습니다.
- 서비스 함수도 `requirePermission`으로 한 번 더 확인합니다.

## 역할

| 역할 | 이름 | 권한 |
| --- | --- | --- |
| `SUPER_ADMIN` | 최고 관리자 | 전부 |
| `OPERATIONS_MANAGER` | 운영 총괄 | 대시보드, 작업함 보기·배정, 캠페인 보기·관리·진행, 리뷰 검수, 리뷰어 보기·제한, 사업자 보기·검증, 스탬프·리워드 보기, 문의 보기·답변, 분쟁 보기·조사·종결, 콘텐츠·설정 보기, 공지 발송, 감사 로그 보기, 관리자 권한 보기, 자동화 보기·실행 |
| `CAMPAIGN_MANAGER` | 캠페인 담당 | 대시보드, 작업함 보기, 캠페인 보기·관리·진행, 리뷰어·사업자 보기, 매장 검증 |
| `REVIEW_MANAGER` | 리뷰 검수 담당 | 대시보드, 작업함 보기, 캠페인 보기, 리뷰 검수, 리뷰어 보기, 분쟁 보기 |
| `REWARD_MANAGER` | 리워드 담당 | 대시보드, 작업함 보기, 리뷰어 보기, 스탬프 보기·보정, 리워드 보기·상품·재고·교환 처리 |
| `SUPPORT_MANAGER` | 고객지원 담당 | 대시보드, 작업함 보기, 캠페인·리뷰어·사업자 보기, 문의 보기·답변, 분쟁 보기·조사 |
| `CONTENT_MANAGER` | 콘텐츠 담당 | 대시보드, 콘텐츠 보기·작성·게시, 공지 발송 |
| `ANALYST` | 분석 담당 | 대시보드, 캠페인·리뷰어·사업자·스탬프·리워드 보기, 감사 로그 보기 |

정의는 `server/migrations/004_admin_permissions.sql`, 권한 키 설명은 `server/admin-permissions.mjs`의 `PERMISSIONS`에 있습니다(37개).

## 권한 키

| 영역 | 키 |
| --- | --- |
| 운영 | `dashboard.read`, `inbox.read`, `inbox.assign` |
| 캠페인 | `campaign.read`, `campaign.manage`, `campaign.operate`, `review.moderate` |
| 리뷰어 | `reviewer.read`, `reviewer.restrict`, `reviewer.policy` |
| 사업자 | `business.read`, `business.verify`, `business.product` |
| 스탬프·리워드 | `stamp.read`, `stamp.adjust`, `reward.read`, `reward.manage`, `reward.inventory`, `reward.fulfill` |
| 지원·분쟁 | `support.read`, `support.reply`, `dispute.read`, `dispute.manage`, `dispute.resolve` |
| 콘텐츠·설정 | `cms.read`, `cms.edit`, `cms.publish`, `settings.read`, `settings.manage`, `announcement.send` |
| 보안 | `audit.read`, `audit.export`, `admin.permission.read`, `admin.permission.manage` |
| 자동화 | `automation.read`, `automation.manage`, `automation.run` |

분쟁 종결(`dispute.resolve`)은 조사(`dispute.manage`)와, 콘텐츠 게시(`cms.publish`)는 작성(`cms.edit`)과 분리했습니다.

## 역할 부여·회수

`POST /admin/console/admins/:id/roles` `{role, action: grant|revoke, reason}` (`admin.permission.manage`)

| 차단 | 응답 |
| --- | --- |
| 자기 계정 변경 | 403 `SELF_CHANGE` |
| 내가 가지지 않은 권한이 든 역할 부여 | 403 `ESCALATION` |
| admin이 아닌 계정 | 422 |
| 이미 가진 역할 부여 | 409 `DUPLICATE` |
| 마지막 SUPER_ADMIN 회수 (모든 SUPER_ADMIN 배정을 잠근 뒤 확인) | 409 `LAST_SUPER_ADMIN` |

변경은 감사 로그 `admin.role.grant`·`admin.role.revoke`에 남습니다.

## 초기 부트스트랩

`seed()`는 SUPER_ADMIN이 한 명도 없는 DB에서만 `operator`에게 SUPER_ADMIN을 줍니다. 개발 관리자 계정의 기본 역할은 계정을 처음 만들 때만 배정하므로, 회수한 역할이 서버 재시작으로 되살아나지 않습니다.

## 검증

`tests/phase06.test.mjs`의 통합 테스트가 콘솔 라우트 전부(36개)에 대해 비로그인 401, 리뷰어·사업자 403, 권한 없는 관리자 403 `PERMISSION_DENIED`, 권한 있는 관리자 비거부(500 없음)를 확인합니다.
