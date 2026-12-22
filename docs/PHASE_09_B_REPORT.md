# STAMPY Phase 09-B 결과 보고서

## Phase 10 브랜치에서 다시 확인한 인증과 세션

`feature/phase-09-b-authentication`의 `fccf7ed`까지 9개 커밋이 09-A 위에 추가됐다. `server/auth`, `app/auth`와 이관 012를 확인했다. 로컬 GoTrue v2.177.0으로 리뷰어·브랜드 가입과 이메일 확인, 로그인·복구·세션 폐기, MFA, 조직 접근을 재검증했다. 소셜 로그인은 대역 서버를 사용한다. 외부 메일과 실제 소셜 제공자는 미검증이다.

[사후 통합 검수](PHASE_08_5_REPORT.md)에서 이전의 08.5 자료 공백과 이번 시험 결과를 구분했다. 아래는 09-B 종료 당시의 기록이다. 이후 구현과 원격 상태는 [Phase 10 결과](PHASE_10_REPORT.md)에서 확인한다.

## 기존 단계 종료 기록

2026-12-13 기준 로컬 인증 및 업무 통합을 검증했다. 운영 인증 활성화는 보류한다.

## A. 인수인계

시작 브랜치는 feature/phase-09-a-production-infrastructure, 기준 커밋은 1e1f970이다. 확인한 원격 main은 f2952d9였다. 작업 시작 시 미커밋 변경은 없었다. 09-A의 PostgreSQL 17, PGlite, Node HTTP·동일 출처 정책, 공급자 계약, outbox, 비공개 파일 실습과 호스팅 셸을 재사용했다. 기존 개발 계정 선택과 dev_sessions는 개발 전용이다. 기존 accounts·account_roles·memberships·admin_role_assignments와 활동 이력은 유지하고 인증 실습용 DB를 별도로 만들었다.

08.5 검수 보고서와 QA_RELEASE_READINESS.md는 없었다. 09-A의 컨테이너 Chromium 제약과 외부 키·관리형 서비스 검증은 남아 있다. [09-A 보고서](PHASE_09_A_REPORT.md)를 참고한다.

## B. 회원 시스템

이메일 가입·확인·재전송·로그인·비밀번호 재설정, 사용자별 온보딩, 세션 관리, 주소·비밀번호·소셜 연결 변경, 알림·마케팅 설정, 버전별 동의 이력과 논리적 탈퇴를 구현했다. 최초 소셜 가입에도 별도 이메일 인증과 비밀번호를 요구한다. 복수 역할 자동 전환과 기존 계정 병합은 제공하지 않는다.

- [리뷰어](REVIEWER_ONBOARDING.md)는 빈 지갑과 기존 프로필·추천·신청·미션·리워드를 이용한다.
- [브랜드](BUSINESS_ONBOARDING.md)는 조직을 만들거나 초대를 수락하고 조직을 바꿀 수 있다. 기본 pending으로 초안 등만 허용한다.
- [계정 모델](ACCOUNT_MODEL.md), [소셜 연결](ACCOUNT_LINKING_POLICY.md), [탈퇴](ACCOUNT_WITHDRAWAL_POLICY.md)를 참고한다.

## C. 인증 보안

[인증 구조](AUTH_ARCHITECTURE.md)와 [세션](SESSION_SECURITY.md)에 따라 GoTrue에서 비밀번호를 확인한다. DB에는 세션 HMAC만 보관하고 HTTPS 호스팅은 __Host- 쿠키를 사용한다. 역할·멤버십·계정 상태·동의·소유권을 서버가 확인한다. OAuth는 고정 콜백, 브라우저에 묶인 일회용 state, 공급자별 PKCE, 서버 프로필 조회를 적용한다. 개발 인증 경로를 닫고 오류 시 개발 계정으로 전환하지 않는다.

[운영자](ADMIN_AUTHENTICATION.md)는 최초 오프라인 초대, 별도 로그인, [TOTP](ADMIN_MFA_GUIDE.md), Phase 06 세부 권한과 최근 인증을 사용한다. [복구](ACCOUNT_RECOVERY.md)는 별도 승인 절차로 한정한다. 최고 관리자 전원 분실 복구 훈련은 운영 전 과제다.

## D. 외부 서비스

| 항목 | 구현과 검증 | 외부 상태 및 활성화 조건 |
|---|---|---|
| 이메일 인증 | 실제 GoTrue LOCAL_VERIFIED | 관리형 Supabase 미검증. 별도 프로젝트·키, Data API 차단, 이메일·세션 설정과 정책 검수 필요 |
| 인증 메일 | 로컬 파일 LOCAL_VERIFIED, Resend IMPLEMENTED | 외부 발송 미실행. 도메인·DNS, 키, 발신자, 별도 발송 승인과 재시도·반송 검증 필요 |
| 카카오 | 서버 어댑터 MOCK_VERIFIED | 앱·REST 키·secret·콜백 미등록. 동의 심사와 공식 버튼, 웹 PKCE 실왕복 필요 |
| 네이버 | 중첩 ID 처리 서버 어댑터 MOCK_VERIFIED | 앱·ID·secret·콜백 미등록. 검수·PKCE 지원과 실제 응답 확인 필요 |
| 관리자 MFA | otpauth와 PG LOCAL_VERIFIED | 별도 외부 키 발급 불필요. 비밀키 관리, MFA 복구와 운영 접근 검토 필요 |

SANDBOX_VERIFIED, LIVE_VERIFIED 항목은 없다. [환경 변수](ENVIRONMENT_VARIABLES.md), [공식 자료와 등록 가이드](EXTERNAL_SERVICE_SETUP_GUIDE.md), [진단](INTEGRATION_STATUS.md)을 참조한다. 직접 문서 도메인 접근은 403으로 차단되어 공급자 공식 공개 저장소로 교차 확인했다.

## E. 테스트

[명령·증빙과 한계](AUTH_TEST_REPORT.md)에 정리했다. 인증 9건, 일반 회귀 39건, PG 18건, 인프라 4건, 호스팅 브라우저 1건이 통과했다. 누적 실행 기준 71건이며 일부 시나리오는 서로 다른 DB에서 반복된다. 실제 모바일 Chromium과 서버 API의 검증 범위를 분리했다. 기존 08.5 전용 검증은 NOT RUN이다.

## F. 외부 서비스와 비용

외부 회원가입과 앱 생성, 실제 이메일·문자, 개인 정보 입력, 결제·계약, 도메인 구매, 운영 데이터 변경·배포를 하지 않았다. 유료 서비스 비용은 발생하지 않았다. 실습 계정과 링크는 전용 임시 DB 및 Git 제외 수신함에 남는다. 실습을 종료할 때 데이터와 키의 보관 필요성을 확인한다.

## G. Git과 빌드

작업 브랜치는 feature/phase-09-b-authentication이다. 940c08d에 격리 환경과 모델, 49a0d80에 인증·서버 권한, f97934c에 화면, a83a4b4에 세션·진단 강화, 2acf0d9와 d6b741f에 테스트, abc8abb에 안내서, 1f38c50에 수동 CI를 기록했다. 결과·진행 문서는 마지막 보고 커밋에 포함한다. 전체 파일은 git diff --name-status 1e1f970..fccf7ed로 확인한다. 운영·개발·공개 데모 빌드는 통과했다. 원격 푸시·main 병합·원격 CI 실행은 하지 않았다.

## H. Phase 09-C 인계

1. organization_checks의 pending·verified·restricted와 소유자 FK를 바탕으로 실제 증빙 검토, 상태 변경 사유·이력, 만료·철회·재심사 및 소유권 이전 절차를 설계한다. 일반 가입 조직을 자동 승인하지 않는다.
2. 09-A의 비공개 저장소 계약과 로컬 서명 경로를 재사용할 수 있다. 관리형 버킷, 조직별 RLS, 악성 파일 검사, 단기 열람과 접근 감사·파기 검증이 필요하다. 실제 증빙은 수집하지 않았다.
3. test-09b를 운영 법률 문서와 구분한다. 재동의·미해결 활동·조직 분쟁·잔액·보존 기간과 개인정보 삭제, 공급자 탈퇴 동기화 정책을 확정한다.
4. 실제 이메일·소셜 왕복, 가입 실패 후 공급자와 DB 정합성 복구, 쿠키·프록시·키 교체, 관리자 복구, 대규모 요청 제한을 검증한다. 09-C 구현과 10단계 주문·결제는 이번 작업에 포함하지 않았다.
