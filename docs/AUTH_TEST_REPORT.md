# 09-B 로컬 검증 기록

2026-12-13, Node 24.22.3, Chromium 156.0.8078.79, PostgreSQL 17.12, Supabase Auth GoTrue v2.177.0. 09-A 일반 테스트 PG는 55432, 인증 실습 PG는 55433, 인증 공급자는 59999에 격리했다. GoTrue는 실제 Docker 서버다. 카카오·네이버는 루프백 가상 HTTP 공급자다. 메일은 로컬 파일 수신함으로만 전달했다.

## 결과

| 실행 명령 | 최종 결과 | 범위 |
|---|---|---|
| npm run typecheck | PASS | TypeScript |
| npm run build:phase02 | PASS | 개발 셸과 46개 정적 경로 |
| npm run build:production | PASS | 운영 루트 셸, 인증 UI 코드 분할 |
| npm run build | PASS | 임시 복사본에서 공개 46개 셸과 review tree. 추적된 데모 파일 유지 |
| npm run check:public | PASS | Git 추적 파일, dist 자격정보·개발 경로 검사. 실습용 변수 주입 검사도 통과 |
| npm run auth:up 및 /health | PASS | GoTrue와 PG 실동작 |
| npm run test:auth | PASS 9/9 | 아래 인증 시나리오 |
| npm run test:infra | PASS 4/4 | 설정·호스팅 차단, 저장소, 보안 헤더·요청 제한, 지도 실패 |
| npm run test:pg | PASS 18/18 | 실제 PG 이관·동시성, 큐, PDF·회귀, 운영 경계 |
| npm run test:hosted | PASS 1/1 | 호스팅 셸, 지도·미설정 로그인 |
| 아래 기존 회귀 명령 | PASS 39/39 | 공개 데모, Phase 02~08과 모바일·데스크톱 브라우저 |
| npm run db:migrate | PASS | 09-A의 로컬 stampy_test에서 012까지 적용 |
| npm run worker -- --once | PASS | 로컬 단발 작업자 |
| npm run backup:drill | PASS | 로컬 별도 DB 두 개, 12개 이관, 69개 비교 대상 테이블, 감사 19건, 잔액·재고 일치. 인증 DB의 백업 복구는 별도 범위 |

테스트 실행 합계 71건, 최종 실패 0건, 스킵 0건이다. PG와 기존 회귀에 일부 같은 시나리오가 포함된다. 08.5 전용 보고서·QA 스크립트는 현재 저장소에서 찾을 수 없어 NOT RUN이다. 실제 외부 공급자·호스팅·HTTPS, 컨테이너 내 PDF 재검증 및 원격 GitHub Actions는 실행하지 않았다. 실제 결제·발송·사업자 인증도 범위 밖이다.

```bash
export STAMPY_CHROME=/usr/bin/chromium
node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,admin-browser,business-browser,analytics-browser,reviewer-browser,phase08-browser}.test.mjs
```

[인증 실행 방법](AUTH_PROVIDER_GUIDE.md)과 [09-A의 별도 테스트 DB 설정](POSTGRESQL_MIGRATION_GUIDE.md)을 따른다. 두 테스트 DB 환경 변수를 섞지 않는다. 인증 테스트는 테스트별 PG 스키마를 만들고 종료 시 해당 스키마만 제거한다. 테스트 키·메시지·브라우저 프로필·덤프를 증빙에 포함하지 않는다.

## 인증 9건의 범위

- tests/auth-browser.test.mjs 1건. 375×812 실제 Chromium에서 리뷰어 가입, 선택 동의 기본 해제, 로컬 링크 진입, 인증·로그인과 프로필, PG 생성 확인, 새로고침, HttpOnly 확인, 로그아웃, 비밀번호 재설정, 외부 next 거부와 재로그인을 검증했다. 같은 브라우저에서 브랜드 가입·조직 생성과 대기 표시, 운영자 초대 수락·비밀번호·인증 앱 등록과 업무함도 확인했다.
- tests/auth-social.test.mjs 2건. 카카오와 NAVER 각각 격리된 HTTP 서버에서 S256 challenge, 정확한 콜백, 상태·브라우저 불일치, 만료, 재사용, 거부, 장애, 유효하지 않은 토큰, 프로필 오류, 이메일 없는 신규 가입, 재로그인, 중복 연결 방지와 비밀번호 확인 후 연결·해제를 검증했다. 실제 외부 OAuth 왕복은 BLOCKED다.
- tests/auth.test.mjs 6건. 형식·중복·잘못된 자격·미인증·링크 만료와 재사용·다른 주소·재설정 전후·재발급 제한, 필수 동의와 버전·철회, 프로필·이메일·비밀번호·탈퇴를 검증했다. API 출처와 CSRF, 쿠키 교체·변조·기기 회수·유휴/절대 만료, 관리자 최초 초대와 중복 방지, MFA 실패·재사용·최근 인증, 자기 권한 변경·회수·정지, 미설정 공급자, 역할 변조와 권한 경계를 확인했다.
- 실제 회원 API로 조직 생성·초안·공개 제한, 다른 조직 접근 거절, 초대 대상·만료·일회성·전환을 확인했다. 별도 검증 완료 테스트 조직과 신규 리뷰어 3명, MFA 운영자로 캠페인 승인·신청·선정·방문·리뷰 보완과 승인, 스탬프 적립·교환, 신청자 업무와 보고서를 검증했다. 이 업무 전체 흐름은 HTTP 통합 테스트다.
- 민감정보 점검은 세션·링크 원문 미보관, 회원 행에 비밀번호 미저장, 암호화한 TOTP와 감사 이력, 동의 수정 거부, 실습 DB 개발 덤프 차단을 포함한다. 최종 로컬 실행 로그를 실습 변수·발급 링크 값·쿠키·OTP URI와 비교했으며 노출을 발견하지 못했다. 외부 프록시·공급자 로그는 미검증이다.

## 수정 및 한계

초기 PG 실행에서 기본 실행 격리로 Chromium이 시작하지 못해 PDF와 작업자 2건이 실패했다. 브라우저 실행 가능 호스트에서 다시 실행해 통과했다. 테스트 서버의 임시 포트가 확정되기 전 콜백과 메일 출처를 만들던 문제를 수정했다. 재전송 누적 횟수와 타 조직 404 기대값을 바로잡고 스탬프 표시 시각이 localStorage에 남던 것을 개선했다. 공개 검사에 걸린 실습 URL 조립은 URL 객체로 분리했다. 기존 09-A 컨테이너 PDF 제약은 해소되었다고 판단하지 않는다.

검증 코드는 tests/auth*.test.mjs와 tests/helpers/identity.mjs, 재현 명령은 .github/workflows/infra.yml에 있다. Node에서 기존 catalog.ts의 모듈 형식 경고가 발생한다. 기준 커밋과의 git diff --check는 새 012 SQL의 마지막 빈 줄 하나를 지적한다. 적용된 마이그레이션의 체크섬을 유지했다.
