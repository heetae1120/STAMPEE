# 인증 구조

Node 24의 기존 HTTP 서버와 PostgreSQL을 사용한다. 브라우저는 동일 출처 /api/v1에 요청한다. server/providers.mjs의 attachAuth가 DB 연결 이후 server/auth/index.mjs를 초기화한다. 서버가 삽입한 stampy-auth 메타 태그는 화면 선택용이다. 보호 여부는 HTTP 라우터와 업무 API가 판단한다.

1. 가입 시 서버가 역할, 비밀번호 확인, 개발용 필수 동의를 검사한다. GoTrue 관리자 API로 미인증 계정을 만들고 STAMPY 계정과 외부 subject를 연결한다. 비밀번호는 GoTrue에서만 저장·검증한다.
2. 일회용 인증 링크와 가입 비밀번호를 함께 확인한다. GoTrue가 비밀번호 확인 후 돌려주는 email_not_confirmed를 로컬 버전에서 검증했다. 이 동작이 바뀌면 호환성 검증 전 활성화를 보류한다.
3. 로그인은 공식 auth-js SDK로 signInWithPassword, getUser, 로컬 범위 signOut을 순서대로 실행한다. 고정된 인증 서버가 검증한 토큰의 iss, sub, aud, exp와 회원 이메일·확인을 대조한다. STAMPY DB에 공급자 세션을 복사하지 않는다.
4. 인증된 회원은 [서버 세션](SESSION_SECURITY.md)과 [계정 모델](ACCOUNT_MODEL.md)을 거쳐 기존 리뷰어·브랜드·운영자 API를 사용한다. 소셜은 [별도 서버 어댑터](ACCOUNT_LINKING_POLICY.md)를 사용한다. 역할과 조직은 DB에서 가져온다.
5. 개발 DB와 별개인 test 인증 서버는 .stampy-local/inbox에만 메일을 남긴다. 호스팅은 미설정 시 공개 조회만 가능하며 인증 초기화 오류 시 시작을 중단한다. staging은 명시적으로 승인한 발송 설정이 필요하다. production의 인증 활성화는 운영 정책 검토까지 코드에서 차단한다.

## 장애 경계

등록·변경 중 외부 Auth와 앱 DB에 분산 트랜잭션은 없다. DB 커밋 실패 뒤 외부 계정만 남거나 메일 전송 실패로 유효 링크만 남을 수 있다. 사고 시 요청 ID로 발급 시각과 subject를 대조하고, 접근을 보류한 상태에서 재발급·정합성 복구를 승인받는다. 운영 전 작업 큐, 재시도와 고아 계정 점검 절차를 검증한다. 발송 메타데이터만 저장하는 기존 email_outbox는 로컬 검증용이다. 관리형 프로젝트의 Data API 노출 차단, 전용 권한, RLS 및 키 교체·복구 훈련이 필요하다.
