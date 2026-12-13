# STAMPY 작업 지침

## Phase 10 변경 규칙

[시험 순서](docs/PAYMENT_TEST_REPORT.md)와 [상태 전이](docs/PAYMENT_STATE_MACHINE.md)를 확인한다. 015~018 이관과 승인 원금은 보존한다. 운영 활성화와 외부 시험은 별도 승인 대상이다. PG 호출 전에 트랜잭션을 끝내고 기존 작업 UUID로 조회·복구한다. 신규 신청과 공개에 회원 구매 권리를 검사하고 금전 환불에서 리뷰어 보상 원장을 건드리지 않는다.

- UI 변경 전에 DESIGN.md와 CLAUDE.md를 읽고 기존 브랜드와 업무 규칙을 유지한다.
- 개발은 Node 24와 npm ci, npm run dev:phase02를 사용한다. 클라우드에서 PORT=3000을 권장한다. 공개 npm run build는 추적된 Pages 파일을 바꾼다. 호스팅 검증은 npm run build:production을 쓴다.
- 적용한 이관 SQL은 수정하지 않는다. append-only 원장·감사 기록과 서버 권한 검사를 유지한다. 운영 환경에 개발 시드, 계정 선택, 모의 결제를 넣지 않는다.
- npm run typecheck, npm run test:infra와 변경 영역의 기존 회귀 테스트를 실행한다. [PG 실습](docs/POSTGRESQL_MIGRATION_GUIDE.md)은 격리된 로컬 DB에서만 한다.
- 외부 키, 개인 정보, 덤프를 커밋하지 않는다. 실제 연동·발송·계약·배포는 별도 승인 대상이다. [09-A 인계](docs/PHASE_09_A_REPORT.md)를 참조한다.

## Phase 09-B 인증 변경

[인증 구조](docs/AUTH_ARCHITECTURE.md)와 [검증 절차](docs/AUTH_TEST_REPORT.md)를 먼저 확인한다. 로컬 인증은 npm run auth:up으로 분리하고 npm run build:production 후 npm run test:auth를 사용한다. 개발 계정, 외부 발송, 사업자 인증 완료를 자동 적용하지 않는다. 수신함, TOTP, 쿠키, 인증 링크를 로그와 Git에 남기지 않는다.
