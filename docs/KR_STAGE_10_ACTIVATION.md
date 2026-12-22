# 국내 10단계 · 외부 소셜 가입 활성화와 복구

**현재 일반 가입과 실결제는 차단 상태다.** 이 문서는 승인 후의 절차다. 실제 개발자 콘솔, 도메인, Render, Supabase, Resend와 운영 계정을 이번 작업에서 변경하지 않았다. 기존 시험 서버에는 일반 가입 콜백을 추가하지 않는다.

## 대표자 준비 사항

| 항목 | 필요한 결정과 증빙 |
|---|---|
| 서비스 책임자 | 운영 주체, 고객지원·개인정보 연락처, 약관·수집 목적·보유/파기 기간, 제3자·위탁·국외 이전, 탈퇴 및 재가입 정책, 선택 마케팅 문안과 버전·시행일을 검토한다. 모의 약관은 사용하지 않는다. |
| 서비스 주소 | 실제 통제 가능한 HTTPS 도메인과 인증 메일 발신 도메인을 정한다. 로고·서비스 소개, 동의 화면, 철회·탈퇴·문의 경로, 공개 개인정보처리방침과 이용약관 URL을 준비한다. |
| [카카오 개발자](https://developers.kakao.com/console/app) | 일반 서비스 전용 앱과 관리 권한을 확인하고 서비스 정보·웹 도메인·카카오 로그인·리다이렉트 주소를 등록한다. REST API 키와 Client Secret을 서버 비밀 저장소로 전달한다. 자동 연결과 인가 코드 방식, OIDC 비사용, 불필요한 프로필 항목 미요청을 확인한다. 필요한 앱 상태 및 동의 항목 승인을 별도로 확보한다. |
| [네이버 개발자](https://developers.naver.com/apps/#/list) | 등록된 앱의 소유권과 서비스 URL, 웹 환경, 콜백 및 최소 제공 항목을 대조한다. 일반 사용자 검수는 미승인이다. 서비스 카테고리·로고·운영자 정보, 로그인 버튼부터 동의·가입·사용·연결 해제까지의 실제 화면과 설명, 요청 권한별 이유, 검수용 접근 방법을 준비한다. 담당자 승인 후 신청하고 결과를 보관한다. 이번에는 신청하지 않았다. |
| 운영 환경 | [Supabase](https://supabase.com/dashboard) 전용 프로젝트, [Resend](https://resend.com/domains) 인증 발신자와 웹훅, [Render](https://dashboard.render.com/) 또는 호환 웹·작업자, 백업과 장애 담당자를 지정한다. 실제 테스트 계정 사용 범위, 수신자와 테스트 일정을 승인한다. |

이번 작업 비용은 0원이다. 외부 가입·구매·카드 등록이 없었다. 향후 도메인, 상시 웹·작업자, 메일 한도, DB·스토리지 및 백업은 비용이 생길 수 있다. 현재 요금과 심사 기준은 계약 전 각 콘솔에서 다시 확인한다. 키·테스트 계정·인증 링크는 채팅이나 Git으로 보내지 않는다.

## 승인 전 공식 문서 대조

이 실행 환경의 HTTPS 프록시가 공식 개발 문서에 403을 반환했다. 아래는 확인할 원문과 **코드의 현재 가정**이다. 최신 문서 대조, 버튼 규격과 원격 동의 철회 정책 확인 및 실제 왕복은 미완료다.

- [카카오 REST](https://developers.kakao.com/docs/latest/ko/kakaologin/rest-api) · [디자인](https://developers.kakao.com/docs/latest/ko/kakaologin/design-guide). `kauth.kakao.com/oauth/authorize`, `/oauth/token`, `kapi.kakao.com/v2/user/me`, S256, 재인증용 `prompt=login`, 비연결 상태 처리와 Long 회원번호를 확인한다. 기존 카카오 버튼 에셋을 유지했다.
- [네이버 API](https://developers.naver.com/docs/login/api/api.md) · [버튼 가이드](https://developers.naver.com/docs/login/bi/bi.md). `nid.naver.com/oauth2.0/authorize`, `/oauth2.0/token`, `openapi.naver.com/v1/nid/me`, 토큰 요청의 state, `auth_type=reauthenticate`, PKCE와 응답 ID 형식, 거절 응답을 대조한다. 기존 N 로고와 흰 배경 조합은 검수 전 시안이다. 검수용 화면은 실제 승인 환경에서 다시 촬영한다.
- 내부 해제는 제공사의 원격 토큰 폐기나 앱 연결 해제와 다르다. 탈퇴 시 제공사별 의무, 이용자 주도 철회 이벤트, 재인증 강제 여부와 접근 토큰 수명 정책을 대조하고 필요 시 별도 연동을 추가한 뒤 공개한다.

## 주소와 환경변수

아래 `{APP_BASE_URL}`은 승인된 HTTPS 원점이다. 끝 슬래시, 와일드카드, 임의 next, 쿼리와 프래그먼트를 붙이지 않는다. 외부에 등록할 주소는 다음 두 개다.

- `{APP_BASE_URL}/api/v1/auth/callback/kakao`
- `{APP_BASE_URL}/api/v1/auth/callback/naver`

로컬 모의 제공사는 127.0.0.1의 전용 포트만 사용한다. 실제 개발자 앱에는 등록하지 않는다. 기존 시험·초대 환경에 공개용 비밀을 복사하지 않는다.

| 범위 | 설정 |
|---|---|
| 기본 차단 | `PUBLIC_SOCIAL_SIGNUP_ENABLED=false`, `PUBLIC_SIGNUP_ENABLED=false`. 실제 승인 전 유지한다. 소유자 시험 플래그나 `STAGING_SOCIAL_INVITE`로 대체할 수 없다. |
| 전용 대상 | `APP_ENV=production`, `APP_BASE_URL`, `DATABASE_URL`, `DATABASE_SCHEMA=stampy`, `DATABASE_SSL_MODE=verify-full`, `AUTH_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVER_SECRET_KEY`, 서로 다른 32바이트 난수의 64자리 hex `SESSION_SECRET`과 `ENCRYPTION_KEY` |
| 발신·증빙 | `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `EMAIL_FROM`, `AUTH_SEND_ENABLED`, `STORAGE_PROVIDER=supabase`, `EVIDENCE_STORAGE_APPROVED`. 시험 발신 주소와 공개 버킷 금지 |
| 승인된 앱만 | `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`, `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `NAVER_PKCE`(기본 false, 명세·실측·승인 기록 일치 필요). 미승인 앱은 승인 목록과 환경변수 양쪽에서 제외한다. |
| 격리 | `PRIVATE_BETA_ENABLED=false`, `KAKAO_ADMIN_TEST=false`, `KAKAO_OWNER_SIGNUP=false`, `KAKAO_TRIAL_CAMPAIGNS=false`, `TRANSACTION_SEND_ENABLED=false`. 초대, 시험·모의 인증, 이관용 변수는 상시 주입하지 않는다. |
| 무료 모집 | 승인된 공개 환경에서만 `FREE_RECRUITMENT_ENABLED=true`, `PAYMENT_ENABLED=false`, `PAYMENT_PROVIDER=disabled`, `PAYMENT_MODE=OFF`, `PAYMENT_TEST_APPROVED=false`, TOSS 키 없음 |

## 순서와 출시 전 확인

1. [9단계 복구 원칙](KR_STAGE_9_DEPLOYMENT.md)을 적용한다. 9단계 배포 명령과 템플릿은 초대 전용으로 고정돼 있어 공개 배포에 재사용하지 않는다. 공개 전용 웹·작업자의 배포 정의와 검증 대상 SHA를 따로 승인한다.
2. 쓰기와 작업자를 멈추고 암호화 백업, 복원 연습, 비공개 객체 및 키 복구를 확인한다. DB 소유자의 1회 승인 세션에서만 `npm run db:migrate`로 001~038 이력과 체크섬을 대조하고 `scripts/identity-grants.sql`을 적용한다. 런타임은 비소유자 `stampy_runtime`을 쓴다. Data API에서 stampy 스키마를 제외하고 RLS·최소 권한, 같은 프로젝트의 Auth 직접 가입 차단 및 자동 이메일 인증 해제, 비공개 `stampy-private`을 확인한다. 예전 시험 DB와 회원은 가져오지 않는다.
3. 일반 가입을 막은 채 격리 검증 환경에서 허용된 테스트 계정만으로 인증·메일 수신·세션·회수와 콜백을 확인한다. 브라우저, 프록시·서버 로그에 인증 쿼리와 토큰을 남기지 않는다. iOS·Android와 브라우저별 취소·만료·재시도, 동일 이메일·중복·탈퇴, 각 역할의 무료 모집과 결제 0건을 확인한다.
4. 정책 승인과 실제 공시 버전을 대조한다. 별도 검토 커밋에서 `server/activation.mjs`의 `releases.production`에 대상(mode, origin, project, database, sender)과 증빙 참조(isolation, directSignupBlocked, domain, identity, email, signup, mailReceipt, legal, publicMail, storage, publicSocial), versions(service, privacy, marketing)를 고정한다. 공급자별 `social.kakao` 또는 `social.naver`에는 clientId, redirect, callback·privacy·approval 검토 참조 및 네이버 pkce 불리언이 필요하다. 비밀키는 기록하지 않는다. 현재 값은 null이다.
5. 별도 공개 승인 뒤에만 웹·작업자 양쪽에 동일한 대상, 승인 앱과 필수 설정, 인증 발신·증빙 승인, 일반 가입과 소셜 가입을 함께 적용한다. 승인 앱이 없으면 기동을 거부한다. 한 앱만 승인되면 그 앱만 허용한다. 세션 회수와 관리자 MFA, 작업자 신호, 실패 집계·마스킹, 접근 통제와 복구 훈련 확인 후에만 접수를 연다.

## 장애 시 중지와 복구

- 우선 관리자에서 가입을 중지한다. 필요하면 모집·신청도 중지하고 유지보수로 전환한다. 한 제공사만 문제면 해당 앱을 승인 목록 및 웹·작업자 설정에서 함께 제거하고 다른 승인 수단이 있는지 확인한다. 재기동 시 비활성 제공사 로그인 세션을 회수한다.
- 전면 중지 시 공개 소셜과 일반 가입을 모두 끄고 무료 모집도 함께 끈 호환 설정을 사용한다. 공개 모드에서 소셜 변수 하나만 끄면 잘못된 조합으로 기동이 차단된다. 운영자 접근과 기존 이메일 세션, 복구 경로를 확인한다.
- 038과 호환되는 승인 버전으로 웹·작업자를 같이 복구한다. 037 실행 파일을 038 DB에 강제 연결하거나 이력을 지우지 않는다. DB 손상 시 원본을 보존하고 별도 DB에 복원한다. 작업자·발송을 끈 채 계정, 연결·동의, 조직, 모집·신청·원장, Auth와 객체, 백업 후 변경분을 대조한다. 재승인과 모의 점검 후 재개하고 중복 발송·중복 지급을 확인한다.
