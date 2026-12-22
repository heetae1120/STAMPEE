# 국내 11단계 검증 결과

**LOCAL PASS** · 최종 실행 기준 통과 201, 실패 0, 건너뜀 0, 취소 0. 아래 명령별 Node 테스트 러너의 집계다. 같은 명령 재시도와 부분 진단은 추가하지 않았다. 한 브라우저 테스트에서 여러 동작을 검증하므로 화면 수와 테스트 수는 다르다.

## 재현 환경

Node.js 24, Docker Compose v2, PostgreSQL 17, 로컬 GoTrue와 Chromium. 저장소에서 `npm ci` 후 `npm run auth:up`, `npm run build:production`을 실행한다. Chromium 자동 탐색이 어려운 경우 `STAMPY_CHROME`에 로컬 실행 파일 경로를 지정한다. 가상 계정·합성 서류·로컬 수신함만 사용한다. 11단계 명령은 시험 프로세스 내에서만 모의 조회를 선택한다.

| 실행 명령 | 통과 |
|---|---:|
| `npm run test:stage11` | 16 |
| `npm run test:auth` | 49 |
| `npm run test:live-auth` | 14 |
| `npm run test:stage10` | 24 |
| `npm run test:social-free` | 1 |
| `npm run test:free` | 5 |
| `npm run test:beta` | 8 |
| `npm run test:stage9` | 17 |
| `npm run test:cutover` | 4 |
| `npm run test:infra` | 6 |
| `npm run test:phase06` | 8 |
| `npm run test:phase08` | 1 |
| `npm run test:phase08-browser` | 1 |
| `npm run test:admin-browser` | 1 |
| `npm run test:commercial-e2e` | 2 |
| `npm run test:launch` | 16 |
| `npm run test:beta-safety` | 13 |
| `npm run test:release-security` | 5 |
| `npm run test:activation-security` | 8 |
| `node --test tests/journey-safety.test.mjs` | 2 |

## 역할별 검수와 수정

- 11단계 브라우저 검사는 격리 서버에서 만든 각 계정의 세션과 최초 신청을 준비하고 독립 Chromium에서 보완 요청부터 진행했다. 브랜드가 근거 변경·재동의·재제출 후 검수자가 새 증빙을 내려받고 모의 상태·진위 확인과 승인, 정지, 재인증을 진행했다. 재인증 요청 알림의 동작 코드도 바로잡았다.
- 콘텐츠 담당자가 운영 기준과 정책을 작성하고 최고관리자가 승인·게시했다. 게시 전 비공개, 체험단 재동의 한 건, 이전 버전 조회와 내부 문서 번호 비노출을 확인했다. 같은 이름의 저장 버튼을 구분하도록 브라우저 검사를 문서·버전별로 한정했다.
- 주요 화면은 320, 360, 375, 390, 412, 430, 768, 1024, 1440, 1920px에서 가로 넘침과 조작 가능 여부를 검사했다. 별도 회귀 검사에서 브랜드 문의 링크 높이가 22px여서 최소 44px로 고쳤다. 64개 화면·8개 너비를 다시 검수해 통과했다. 실행 환경에서 Chromium 연결이 실패했던 인증 검사는 브라우저 실행이 가능한 환경에서 두 묶음 전체를 재실행했다.
- 소셜 및 무료 모집 여정은 최초 가입, 관리자 MFA, 두 브랜드와 세 체험단의 모집·신청·선정·리뷰·보상 및 재시작 후 보존까지 확인했다. 별도 임시 실습 환경에서 로그인, 가입, 사업자 신청, 관리자 로그인·검수·정책, 마이페이지, 공개 정책 8개 경로의 HTML 응답과 결제 OFF를 확인했다.
- API·DB 검사에서 동시 검수와 초안 저장, 권한·MFA, 038에서 온 초안 보존, 시행 예정 문서, 변경된 기준의 게시 차단, 동의 만료, 휴폐업·불일치·시간 초과·미확인 응답을 검증했다. 인증 정지 시 추가 공개·신청을 막고 기존 신청을 보존했다. 무료 모집에서 주문·결제·구매 권리가 생성되지 않았다.
- 기존 034부터 039까지 단계별 이관과 별도 PostgreSQL 복원, 최고관리자 권한 54개 및 런타임 역할 제한을 검사했다. 운영 규칙은 격리 DB에서 운영 조건을 주입해 검증했다.

**STAGING / PRODUCTION — NOT RUN**. 실제 국세청·소셜·메일·PG·저장소·외부 사용자 검증과 운영 배포는 보류했다. 실기기·다른 브라우저 엔진, 실제 법률 검토와 정책 확정도 별도다. [실습 방법과 남은 결정](KR_STAGE_11_REPORT.md)
