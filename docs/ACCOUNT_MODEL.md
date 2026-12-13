# 계정과 조직

012_identity.sql은 001~011을 보존한다. 기존 accounts.id가 신청·원장·스티커·교환·감사 기록의 기준이다. accounts.auth_subject는 GoTrue 고유 ID다. 인증 세션은 members가 있는 계정만 참조한다. 개발 계정을 자동 변환하지 않는다.

| 테이블 | 책임과 불변 조건 |
|---|---|
| members | 가입 시 생성한 account_roles 한 쌍을 FK로 지정한다. 이메일은 정규화 후 유일하다. 이메일 확인, 온보딩, 최종 로그인, 알림, 탈퇴 검토, MFA 상태를 보관한다. |
| social_identities | 공급자와 subject가 기본키다. 같은 회원은 공급자별 최대 하나만 연결한다. |
| consent_events | 정책별 버전, 적용 시작일, 수신 여부와 시각을 추가한다. 변경·삭제는 트리거로 거부한다. |
| organization_checks | organizations와 memberships를 재사용한다. 소유자는 반드시 해당 조직 멤버다. pending, verified, restricted로 분리한다. |
| login_sessions, auth_links, oauth_flows, auth_limits | 세션, 목적별 링크, 일회용 OAuth 상태, 시도 횟수를 원문 토큰 없이 관리한다. |
| identity_runtime | 실습 DB의 개발 시드 진입과 휴대용 스냅샷을 차단하는 표식이다. |

공개 역할은 reviewer와 business다. admin은 지정 이메일 초대만 허용한다. 동시 복수 역할 부여 UI/API는 없다. 확장하려면 서비스 이용 조건과 추가 역할 심사, 활성 역할 선택 및 세션 재발급을 정의해야 한다.

EMAIL_UNVERIFIED에서 이메일 확인 후 ACTIVE가 된다. 필수 동의와 온보딩을 마쳐야 보호 자원에 접근한다. RESTRICTED, SUSPENDED, WITHDRAWAL_PENDING, WITHDRAWN은 접근을 거부한다. 기존 reviewer_profiles.activity_restricted는 체험단 신청에 대한 별도 업무 규칙이다.

test-09b는 2026-12-13 적용 개발용 초안이다. service와 privacy는 필수, marketing은 기본 해제다. 최신 기록을 기준으로 읽고 선택 동의 철회도 보존한다. 운영 정책과 재동의 화면은 09-C에서 확정한다.
