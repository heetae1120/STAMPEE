# 운영 보안 기준선

| 경계 | 09-A 적용 | 남은 검증 |
|---|---|---|
| 네트워크 | HTTPS origin 강제, Host와 Origin 비교, 타 출처 CORS 미허용, HSTS, CSP, nosniff, Referrer 및 Permissions 정책 | 프록시 TLS 종료, HTTP 차단, 인증서 갱신, 지도 SDK 실제 CSP 검증 |
| 요청 | 64 KiB JSON 한도, 운영 공개 GET 허용 목록, API 소켓 주소별 1분 300건 | 프록시 뒤 IP가 공유된다. 인입 계층 분산 제한과 신뢰 프록시 설정 필요 |
| 인증 | dev_sessions와 개발 쿠키는 로컬 한정, HttpOnly·SameSite=Strict, 운영에서는 쿠키 무시 및 모든 쓰기 거부 | 09-B에서 Secure·HttpOnly·host-only 쿠키, CSRF 토큰·Origin 검증, 세션 회전·철회, OAuth state·PKCE 연결 |
| 권한 | 기존 관리자 권한, 조직별 보고서 격리, 감사 append-only 유지 | 실제 사용자와 역할 연결, Storage RLS 및 서비스 역할 최소화 |
| 입력·문서 | 기존 HTTPS URL·자격정보 검사, 임의 URL을 서버가 내려받지 않음. PDF 값 이스케이프, 폰트 내장 | 미디어 출처 제한, CSP 인라인 스타일 축소, 렌더 호스트 네트워크 격리 |
| 파일 | 로컬 UUID 경로, 8 MiB 한도, PNG/JPEG/PDF 시그니처 대조, owner 또는 storage.manage, 짧은 서명 경로와 삭제 | 헤더 검사만으로 전체 안전성은 보장되지 않는다. 디코딩·재인코딩, 악성 파일 검사, 실제 권한 매핑 필요 |
| 관측 | 요청 UUID, 빌드 SHA, 이벤트 종류, 모드만 구조화한다. 웹은 오류 종류만 콘솔에 기록한다 | Sentry 연결·샘플링·스크러빙, 알림 수신자와 보존 정책 검증 |
| 비밀값 | 서버 환경 변수, Docker 컨텍스트 제외, npm run check:public | 정규식 검사는 전체 비밀 탐지 보장이 아니다. 공급자별 회전과 이력 감사 필요 |

상용 인증 보안 검증은 미완료다. 실제 사람의 데이터, PG 키, SMTP 키를 이 실습에 넣지 않는다. 권한 확대나 Chromium 샌드박스 해제로 실행 제한을 해소하지 않는다. 08.5 P0·P1 확인과 11-B 최종 검토 전에는 출시하지 않는다.
