# 로컬 인증 실행과 공급자 선택

Node 24, npm, Docker Compose v2, Chromium이 필요하다. 전용 셸에서 기존 APP_ENV, DATABASE_URL, PORT, NODE_ENV, STAMPY_ENV, 공급자 키 변수가 설정되지 않았는지 확인한다. 프로세스 환경이 Node의 env 파일보다 우선한다.

```bash
npm ci
npm run auth:up
curl --fail http://127.0.0.1:59999/health
npm run auth:start
```

- auth:up은 auth:prepare로 .stampy-local 아래에 권한 0600의 compose.env와 auth.env를 생성한다. 재실행 시 기존 파일을 보존한다. Docker 서비스가 뜬 뒤 health 응답을 확인한다. 로컬 JWT는 30일 유효하다. 만료 시 필요한 자료와 키를 보호하고 폐기 가능한 실습 환경을 새로 준비한다.
- http://127.0.0.1:3400/signup 에서 무작위 @example.test 주소와 가상 정보만 사용한다. .stampy-local/inbox의 최신 JSON을 로컬 편집기에서 열고 link를 같은 컴퓨터 브라우저에 입력한다. 링크를 로그·스크린샷·Git에 남기지 않는다. 계정 설정은 /account, 재설정은 /forgot, 관리자 초대는 [별도 절차](ADMIN_AUTHENTICATION.md)를 따른다.
- 별도 셸에서 npm run build:production 후 npm run test:auth를 실행한다. STAMPY_CHROME의 기본값은 /usr/bin/chromium이다. 테스트는 별도 PG 스키마와 임시 포트를 사용한다. GoTrue 사용자와 메일은 실습 환경에 남는다. 새 테스트는 무작위 이메일을 사용한다.
- 종료 시 서버에 정상 종료 신호를 보낸다. DB는 stampy-auth 프로젝트의 tmpfs이므로 컨테이너 중지·재생성 시 실습 데이터가 사라진다. 기존 09-A DB 포트 55432와 다른 55433에 바인딩한다. 로컬 SMTP, 외부 발송, 실제 OAuth 앱은 사용하지 않는다. 공용 호스트로 포트나 수신함을 공유하지 않는다.
- node --env-file=.stampy-local/auth.env scripts/diagnose.mjs는 현재 설정과 Phase 증빙을 구분한다. 발송과 인증을 시도하지 않는다.

## 공급자

Supabase Auth GoTrue v2.177.0, @supabase/auth-js, oauth4webapi, jose, otpauth 버전은 compose.auth.yaml과 package-lock.json에 고정했다. 직접 가입은 닫고 서버 관리자 생성만 사용한다. 서버에서 제공하는 인증 메일 덕분에 승인 전 외부 SMTP가 필요 없다. 자체 소셜 어댑터는 이메일 유무에 영향받지 않는다. 관리형 Supabase, Kakao, NAVER, Resend의 설정과 현재 확인 범위는 [등록 안내](EXTERNAL_SERVICE_SETUP_GUIDE.md)에 있다.
