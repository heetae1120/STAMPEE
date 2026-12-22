# 소셜 로그인과 계정 연결

카카오와 네이버 모두 서버에서 Authorization Code를 처리한다. Supabase의 이메일 기반 자동 연결 가능성을 피하기 위해 이 프로젝트의 Supabase 소셜 공급자는 꺼 둔다. [Custom OAuth](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/custom-oauth-providers.mdx)는 범용 OAuth2와 email_optional을 제공한다. [서버 구현](https://github.com/supabase/auth/blob/master/internal/api/provider/custom_oauth.go)의 속성 매핑은 최상위 키를 조회한다. NAVER의 resultcode 검사와 중첩 response.id 변환을 보장할 근거가 없어 별도 어댑터를 선택했다.

- POST social은 고정 공급자와 서버 origin으로 URL을 만든다. 5분짜리 state와 HttpOnly 브라우저 쿠키를 묶고 연결은 현재 세션 ID도 요구한다. 카카오와 모의 서버는 S256 PKCE를 사용한다. NAVER의 실서비스 PKCE는 지원 확인 후 켠다. verifier는 AES-GCM으로 암호화한다.
- 콜백은 경로·출처·공급자·state·브라우저를 대조한다. 교환 전 상태를 한 번만 소비한다. oauth4webapi로 응답을 검증하고 고정된 주소에서 코드를 교환하고 프로필을 조회한다. NAVER는 교환에도 state를 전달한다. 카카오 양의 정수 id, 네이버 성공 코드 00과 문자열 response.id만 수용한다. OAuth2만 사용하며 예기치 않은 ID Token은 거절한다.
- 신규 subject는 10분간 가입 화면에 연결한다. 소셜 전용 가입에는 필수 동의와 체험단 또는 브랜드 유형 선택, 프로필 등록이 필요하다. 스테이징에서는 초대 코드도 확인한다. 이메일을 임의 생성하거나 인증된 주소로 간주하지 않는다. 휴대전화·실명·사업자 인증은 별도다.
- 소셜 전용 회원은 유일한 로그인 수단을 해제할 수 없다. 개인정보 내보내기와 탈퇴에는 기존 세션에서 동일 공급자와 subject로 다시 인증해야 한다. 카카오에는 `prompt=login`, 네이버에는 `auth_type=reauthenticate`를 요청하고 성공 후 5분간만 인정한다. 해당 공급자를 끄면 소셜 전용 세션을 무효화한다.
- 이메일 회원은 현재 계정에 로그인해 비밀번호를 확인한 뒤 연결 버튼으로 다시 승인한다. 이메일이 일치해도 자동으로 연결하거나 병합하지 않는다. 스테이징에서는 가입 대기 중인 소셜 계정을 새 이메일·비밀번호 계정에 붙일 수 없다.
- 기존 연결은 같은 내부 ID로 로그인한다. 관리자 소셜 로그인은 허용하지 않는다. 해제는 남는 비밀번호 수단을 실제로 확인한 뒤 세션을 모두 종료한다. STAMPY 연결 해제와 공급자 앱의 동의 철회는 별개다. 운영 전 공급자별 철회 API와 탈퇴 동기화를 검토한다.
- 오류는 고정된 내부 주소로 복귀한다. 외부 인증 URL은 서버가 생성한다. 공급자 이메일, 토큰, 비밀키는 응답과 로그에 기록하지 않는다. 프록시에서 콜백 쿼리와 쿠키도 마스킹해야 한다.
