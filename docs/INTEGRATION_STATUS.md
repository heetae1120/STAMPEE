# 연결 체크리스트

## Phase 13 현재 기준

[검증 분류표](PRODUCTION_ACTIVATION_GAPS.md)와 [실행표](FINAL_INDEPENDENT_QA_REPORT.md)를 우선한다. DB·GoTrue·작업자·복원은 격리 로컬, PG·웹훅·외부 메일·태그는 합성 전송 범위다. 운영 연결 성공으로 판정한 공급자는 없다. 11.5 이하 표는 해당 시점의 이력이다.

## 11.5 당시 기준

[전환 코드 분류](PRODUCTION_ACTIVATION_GAPS.md)와 [외부 등록표](EXTERNAL_SERVICES_FINAL_REGISTER.md)를 현행 기준으로 사용한다. 아래 이전 단계 기록은 당시 증거다.

|영역|로컬 증거|외부 상태|
|---|---|---|
|PG|Mock·주입 transport, 원문 서명·DB 수신함·워커 조회|공식 형식 재확인 전 네트워크 차단. 실제 상점 미검증|
|PDF|호스트 Chromium, Docker worker-paged 장문·동시·복구 통과|기존 Chromium 컨테이너는 차단. 선정 호스트 미검증|
|회원·메일·파일|GoTrue·로컬 객체·통합 복구, 미발송·결과 대역|실제 연동 미실행. 공개 가입·외부 호출 승인 전 비활성|
|운영|마이그레이션 024, 디지털 쿠폰·정책 이력, 기본 진단|상용 약관·공급·비용·베타 미승인|
|검색·마케팅|내부 집계와 동의 시점·철회·오프라인 계약|검색 소유권·외부 SDK·실제 이벤트 검증 보류|

## Phase 11 기준

외부 계약·시험 환경 왕복·운영 검증은 전부 미실행이다. [서비스별 상세 현황](FINAL_SERVICE_SETUP_GUIDE.md)에서 비용과 설정·검증 절차를 확인한다.

| 영역 | 로컬 근거 | 외부 검증 |
|---|---|---|
| PostgreSQL, 회원, 저장·메일 | 실제 로컬 DB·GoTrue·비공개 파일·메일함 | 관리형 프로젝트, 객체와 인증 복원, 실제 수신 대기 |
| 사업자·소셜·지도 | 수동 심사와 모의 계약·오류 흐름 | 등록 후 검수 대기 |
| 구매·환불·정산 | Mock 및 토스 HTTP 전송 대역 | 전체 최신 명세 조회 차단, 계약 상점 미시험. 운영 결제 OFF |
| 공개 정보·검색 | HTTP 본문, 구조화 정보, robots와 XML 생성기 | 소유권과 실제 수집 여부 미검증 |
| 선택 분석 | 최초·최근 출처, 전환, 철회, GA4·GTM·Meta 형식 | 외부 전송 미구현. 광고비 기반 지표 미산출 |
| 감시·호스팅 | 관리자 진단과 호스트 PDF | Sentry는 설정 점검만 제공. 기존 Chromium 컨테이너 차단, worker-paged 로컬 통과 |

아래 표는 Phase 10 당시 기록이다.

## 이번 브랜치의 직접 검증 범위

| 항목 | 확인 방법 | 결과와 경계 |
| --- | --- | --- |
| DB·인증 | 로컬 PostgreSQL 17.12 두 인스턴스 및 GoTrue v2.177.0 | 회원 및 일반 DB 이관 018, 복원 훈련 통과. 관리형 서비스 검증은 남음 |
| PDF | 호스트 Chromium과 기존 `stampy:10-worker` 이미지 각각 확인 | 호스트에서 생성·다운로드 통과. 컨테이너에서는 namespace 권한 오류 |
| 결제 | 실제 DB 기반 Mock과 별도 시험 전송 함수 | Mock 승인·취소·조회 검증. Toss 네트워크 왕복 미실행 |
| 상용 차단 | 운영 설정과 공급자 생성 함수를 직접 검사 | Mock 설정 거부. 결제 모드와 활성 표시를 바꿔도 운영 경로는 OFF |

[검수 근거와 남은 위험](PHASE_08_5_REPORT.md)을 확인한다. 아래 표의 단계명은 각 연결을 처음 다룬 시점이다.

## Phase 10 판정

결제 Mock은 실제 로컬 PostgreSQL과 Chromium으로 검증했다. Toss 결제창과 서버 어댑터는 IMPLEMENTED, 외부 PG 왕복은 UNVERIFIED, 운영은 BLOCKED다. 정산은 시험 JSON 누계 대조만 지원한다. `npm run diagnose`와 관리자 매출·정산 화면은 키 값 없이 상태를 표시한다.

## Phase 09-C 판정

조직 소유자 신청·최근 MFA 검수, 비공개 로컬 증빙, 권리 제한과 개인정보 요청·정책 처리는 LOCAL_VERIFIED다. 국세청과 Supabase Storage 어댑터는 코드만 구현했고 실제 연결은 꺼져 있다. 국세청은 대체 전송 함수로 계약 흐름만 확인했다. [공급자](BUSINESS_VERIFICATION_PROVIDER.md)와 [최종 보고](PHASE_09_C_REPORT.md)를 참조한다.

공식 사이트·키 위치·등록 방법은 [가입 안내서](EXTERNAL_SERVICE_SETUP_GUIDE.md), 전체 변수명은 [등록표](ENVIRONMENT_VARIABLES.md) 참조. 현재 모든 서비스의 외부 SANDBOX_VERIFIED와 LIVE_VERIFIED는 미달이며 운영 활성화는 보류한다. 현재 실가입·결제는 전부 불필요하다.

| 서비스와 공식 사이트 | 필수 여부와 준비 시점 | 코드와 검증 | 키 위치와 설정 | 콜백·웹훅 | 활성화와 비용 판단 |
|---|---|---|---|---|---|
| [PG / Supabase](https://supabase.com/) | 공유 DB 필수, 09-B 전 | pg LOCAL_VERIFIED, 관리형 미검증 | 프로젝트 연결 URI → DATABASE_URL, TLS·pool | 없음 | 격리·권한·복구 승인, 용량·백업 요구 시 유료 검토 |
| [호스팅 / Render 후보](https://render.com/) | 호스트 필수, staging 전 | 웹 Docker LOCAL_VERIFIED | 서비스 환경 APP_BASE_URL, PORT | 같은 origin | TLS·상시 실행비 승인 |
| [Auth](https://supabase.com/) | 인증 필수, 09-B | GoTrue 이메일 LOCAL_VERIFIED, 관리형 미검증 | 프로젝트 API URL·publishable·서버 키, 세션 키 | /confirm | 세션·동의 검수, 활성 계정 한도 확인 |
| 관리자 MFA | 관리자 필수 | TOTP LOCAL_VERIFIED | 서버 암호화 키 | /admin-login | 복구 훈련·보안 검토 필요 |
| [Storage](https://supabase.com/) | 증빙 전 필수, 09-C | 로컬 파일 LOCAL_VERIFIED | API 서버 키·버킷 정책 | 없음 | RLS·만료 검증 후 용량 비용 검토 |
| [카카오](https://developers.kakao.com/)·[네이버](https://developers.naver.com/) | 선택, 09-B | 각 서버 어댑터 MOCK_VERIFIED, 실앱 미설정 | 앱별 ID·secret | /api/v1/auth/callback/kakao 또는 /naver 접미 경로 | 최소 동의·심사 확인, 정책별 비용 재확인 |
| [토스](https://developers.tosspayments.com/) | 유료 모집 전 PG 필수, 10-B | Mock 검증, TEST 어댑터 구현, 외부 미검증 | 상점 API 키 쌍 | /checkout/success, /checkout/fail 및 /api/v1/payments/webhook | 주문·대사·가맹 심사·수수료 승인 |
| [Resend](https://resend.com/) | 이메일 사용 시, 09-B | 발송 코드 IMPLEMENTED, 로컬 수신함 LOCAL_VERIFIED | API Keys, EMAIL_FROM | 현재 없음 | DNS·중복 검증과 발송량 승인 |
| [Maps](https://www.ncloud.com/) | 선택, 도메인 확정 후 | SDK 실패 MOCK_VERIFIED, 목록 LOCAL_VERIFIED | Maps 앱 Web Key ID | origin 허용 목록 | 도메인·호출 예산 승인 |
| [Sentry](https://sentry.io/) | 선택, 11-B 전 | 로컬 로그, 외부 NOT_CONFIGURED | 프로젝트 DSN | 없음 | 보호 설정·이벤트량 승인 |
| Worker | PG 예약 처리 필수 | LOCAL_VERIFIED | 웹과 같은 DB, 독립 풀 | 없음 | 상시 프로세스 비용과 실패 대응 승인 |
| PDF | 보고서 제공 시 필수 | 호스트 LOCAL_VERIFIED, Docker BLOCKED | STAMPY_CHROME | 공개 링크 없음 | namespace 지원 호스트에서 재검증 |

NOT_CONFIGURED는 미설정, CONFIGURED는 설정 존재, MOCK_VERIFIED는 모의 시나리오, LOCAL_VERIFIED는 실제 로컬 동작이다. SANDBOX_VERIFIED는 외부 테스트, LIVE_VERIFIED는 승인된 실제 운영 증거가 필요하다. BLOCKED는 선결 조건이 남은 상태다. CLI는 현재 프로세스와 로컬 DB만 확인한다. 외부 상태를 자동 승격하지 않는다.

09-B의 scripts/diagnose.mjs는 Email Auth, Kakao, Naver, Admin MFA별 현재 설정 상태와 phase09bTestEvidence를 구분한다. IMPLEMENTED는 코드가 있고 기본 설정이 충족된 상태다. 증빙 필드는 [회귀 검증 이력](AUTH_TEST_REPORT.md)을 가리키며 현재 환경 연결 결과가 아니다. 운영 인증은 정책 확정 전 BLOCKED다.
