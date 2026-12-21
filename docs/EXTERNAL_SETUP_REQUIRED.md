# 외부 작업과 승인 경계

**현재 외부 승인 필요** · 사용자 안내상의 시험 서버는 Render, Supabase, Resend를 사용한다. 이번 실행에서는 원격 Git 브랜치만 재확인했다. 시험 주소 조회가 이 환경의 CONNECT 403으로 차단됐다. 호스트의 장애 여부, 현재 실행 SHA, DB 033 적용 여부, 키·용량·백업·요금은 확인하지 못했다.

## 대표자가 확인할 사항

| 순서 | 대표자 확인과 결정 | 개발자가 확인할 결과 |
|---|---|---|
| 1 | [Render](https://dashboard.render.com/)의 STAMPY 전용 서비스에서 배포 SHA, 자동 배포 여부와 작업자 확인. [Supabase](https://supabase.com/dashboard)에서 연결 대상, 복구 지점, Data API 노출 스키마 확인 | 기존 소유자 시험과 신규 초대 환경의 프로젝트·DB·스토리지·비밀 저장소 분리. 실제 변경 전 [이관 절차](KR_STAGE_6_REPORT.md) 검토 |
| 2 | 서비스 운영자 정보, 약관·개인정보·보유 기간과 탈퇴 후 주소 재사용, 선택 마케팅 정책, 신고·문의 담당자 확정 | 효력 있는 정책 버전과 검토 기록 일치, 보관 의무 및 삭제 절차 검수. 관리자 MFA와 비상 복구 담당자 확인 |
| 3 | [Resend 도메인](https://resend.com/domains)에서 사용할 소유 도메인과 승인 수신자 명단 결정. 소유권·DNS 작업과 실제 수신 시험은 별도 승인 | 발신자 인증, 수신 범위, 서명 웹훅, 미도착·재발송·반송·중복, 초대 코드 별도 전달 점검 |
| 4 | 시험 사업자 증빙 범위, 검수 책임자, 모집 정원, 전액 할인 예산·한도와 중단 기준 확정 | 비공개 버킷과 파일 접근, 승인된 시험 상품과 0원 권리 검증. [토스 개발자센터](https://developers.tosspayments.com/)의 TEST 상점 검토는 별도 승인 후 진행 |
| 5 | [카카오](https://developers.kakao.com/console/app)의 기존 콜백과 권한 확인. [네이버](https://developers.naver.com/apps/)의 앱 등록·검수 상태와 동의 항목 확인 | 기존 소유자 전용 시험의 실제 재로그인 검증. 네이버 검수 신청과 소셜 공개 전환은 별도 작업이며 이메일 초대 베타의 필수 조건은 아님 |

실제 DB 이관, Render 웹·작업자 배포, 실메일 검증, 첫 외부 참가자 초대는 각각 승인 후 진행한다. 비밀번호, 개인 이메일 목록, 토큰, 복구 코드는 채팅이나 Git에 남기지 않는다.

## 6단계 사전 점검

[6단계 재검증](KR_STAGE_6_RECHECK.md)에서는 외부 서비스에 접속하지 않았다. 설정을 확인할 때 소유자 시험에는 `npm run check:cutover`, 별도 초대 베타에는 `npm run check:beta`를 사용한다. 설정 일치만으로 발송·증빙·주문·배포를 승인할 수 없다. 초대 전용 DB 읽기 검사는 대상과 접근 승인을 받은 후에만 `--database`로 수행한다.

## 환경별 준비

- **기존 시험 서버**에서만 비밀값이 주입된 원격 셸로 `npm run check:cutover`를 실행한다. 이 도구는 외부로 접속하지 않고 소유자 시험 설정의 누락·충돌 이름만 표시한다. `CONFIGURED_ONLY`는 실제 연결 성공을 뜻하지 않는다. 기존 시험의 `PUBLIC_SIGNUP_ENABLED=false`, 결제 비활성, 소유자 수신함 제한과 카카오 시험 범위를 유지한다.
- **초대 베타**는 별도 staging 환경에 둔다. `APP_BASE_URL`, `DATABASE_URL`, `DATABASE_SCHEMA`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVER_SECRET_KEY`, `SESSION_SECRET`, `ENCRYPTION_KEY`와 공급자 설정은 서버 비밀 저장소에서 관리한다. TLS 검증, 전용 실행 역할과 RLS, Supabase 자체 가입 차단, 비공개 증빙 버킷과 `EVIDENCE_STORAGE_APPROVED`를 확인한다.
- `EMAIL_FROM`은 검증한 도메인의 발신자여야 한다. `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `RESEND_ACCOUNT_EMAIL`, `AUTH_TEST_RECIPIENTS`와 `AUTH_SEND_ENABLED`를 검토한다. 기존 기본 발신자로 여러 명에게 보낼 수 없다. 신규 최고 관리자 초대가 필요하면 검토된 초대 전용 환경에서 결제를 끄고 소유자 수신 주소와 일치하는 승인된 1회 초기화만 사용한다. `scripts/admin-invite.mjs`의 승인값과 수신자 변수는 상시 서버에서 거절된다. 초기화와 발송은 이번에 실행하지 않았다.
- `PRIVATE_BETA_ENABLED`와 공개 가입은 동시 사용이 불가능하다. 소유자 카카오 가입·소셜·검색 색인도 함께 열지 않는다. `server/activation.mjs`의 승인 기록은 비어 있다. 신규 대상과 격리·발신자·정책·수신·스토리지 검토 증거가 없으면 가입을 열 수 없다. 소유자 시험 승인을 재사용하지 않는다.
- 결제 OFF에서는 일반 주문이 차단된다. 시험 모집을 열려면 기존 TEST 상점의 별도 검토 기록, 키·상점·웹훅·계약 검증이 필요하다. 초대 모드에서는 이때도 양수 주문이 거절된다. 실결제·실환불·실지급은 범위 밖이다.

## 비용

이번 작업에서 구매·유료 가입·발송·결제·쿠폰 지급은 없었다. 로컬 검증은 기존 도구를 사용했다. 외부 다인 이메일을 위해 기존에 소유한 발신 도메인이 없으면 등록·갱신 비용이 생길 수 있다. [Render](https://render.com/pricing)의 상시 웹과 작업자, [Supabase](https://supabase.com/pricing)의 별도 프로젝트·백업·저장소, [Resend](https://resend.com/pricing)의 전송량은 실제 플랜과 한도를 확인한 뒤 결정한다. 현재 계정별 견적과 추가 월 비용은 미확정이다. 이번 단계에서 결제를 요구하지 않는다.
