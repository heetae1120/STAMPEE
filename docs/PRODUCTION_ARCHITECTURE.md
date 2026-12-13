# STAMPY 운영 구조 결정

Phase 09-A는 출시 전, 익명 읽기만 가능한 구조다. 기존 React, TypeScript, esbuild, 자체 라우터, SVG와 디자인 토큰, Node HTTP, PostgreSQL SQL을 유지한다.

| 환경 | 입구와 데이터 | 허용 범위 |
|---|---|---|
| DEMO | GitHub Pages /STAMPY/, npm run build | 브라우저 저장과 가상 카탈로그. 비밀값과 API 서버 없음 |
| DEVELOPMENT | npm run dev:phase02, /STAMPY/ | 파일 PGlite 또는 전용 로컬 PG, 개발 계정과 시드 |
| TEST | npm run start:test, /STAMPY/ | 기본 메모리 PGlite, 명시적 테스트 PG, 테스트 전용 어댑터 |
| STAGING | npm start, / | 전용 TLS PostgreSQL. 개발 세션 없음. 테스트 결제 키만 허용 |
| PRODUCTION | npm start, / | 별도 TLS PostgreSQL. 실키 형식만 허용. 실제 인증·결제 비활성 |

## 요청 흐름

브라우저 → HTTPS 종단 및 요청 제한 → Node 컨테이너 → 동일 출처 /api/v1 → 전용 PG 풀. 같은 컨테이너가 dist 셸, JS, 폰트, 승인된 정적 경로를 제공한다. dist만 정적 호스팅하면 서버 모드 표시와 전용 CSS, API가 빠진다. 도메인 루트가 필요하다. 별도 CDN이나 Vercel은 필수가 아니다.

현 서버는 listen, 파일 읽기, 파일형 개발 DB와 타이머를 쓴다. Functions로 바꾸려면 HTTP 핸들러 분리, 콜드 스타트별 풀 상한, 읽기 전용 파일 시스템과 임시 공간, Chromium 바이너리 크기·실행 시간, 외부 스케줄러를 다시 설계해야 한다. 유료 제한값을 가정하지 않고 상주 컨테이너를 택했다. 작업자는 별도 프로세스로 두고 PG 큐를 공유한다. Chromium 격리 지원 호스트가 필요하다.

## 운영 경계

- server/hosted.mjs는 마이그레이션을 확인만 한다. 시드나 개발 인증으로 대체하지 않는다. 승인된 상품, 스티커, 설정은 버전 관리한 별도 초기 SQL로 검토한다. 기본 계정과 실제 가격은 없다.
- 공개 GET은 health, campaigns 목록·상세, content만 통과한다. 상태 시각 갱신은 작업자가 담당한다. React 업무 화면 코드는 포함하되 역할별 조회와 쓰기는 09-B 전까지 잠근다. 서버 장애 시 데모 값을 운영 데이터로 사용하지 않는다.
- 서버 설정 점검은 npm run diagnose로만 한다. [공급자 상태](INTEGRATION_STATUS.md)와 [보안](PRODUCTION_SECURITY_BASELINE.md)을 함께 검토한다.
- Supabase는 PG 후보, Auth·Storage는 교체 가능한 후보로 둔다. 한 프로젝트에서 staging과 production을 공유하지 않는다. 외부 실연동, 정식 운영자 지정, 법적 동의·개인정보 수명, 구매 권리·환불은 별도 단계다.
