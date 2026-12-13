# STAMPY Phase 09-C 결과와 인수인계

2026-12-13 기준 **격리된 시험 환경에서 수동 사업자 검수와 회원 권리 경로를 검증했다.** 실사업자 인증, 법률 검토 완료 또는 출시 승인을 의미하지 않는다.

## 1. 기준과 작업 범위

- 시작은 feature/phase-09-b-authentication의 fccf7ed, 변경 파일이 없는 상태였다. 원격 main은 시작·마감 확인 모두 f2952d9다. 작업 브랜치는 feature/phase-09-c-business-verification이다. 최종 실행 코드 140e4d5, 기술 문서 03618f3에 이 보고서와 [진행 기록](PHASE_09_C_PROGRESS.md)을 추가했다. 보고서 커밋은 `git log -1 --format=%h -- docs/PHASE_09_C_REPORT.md`로 확인한다.
- [09-A](PHASE_09_A_REPORT.md)의 실제 PostgreSQL·기존 개발 PGlite·저장소와 운영 셸, [09-B](PHASE_09_B_REPORT.md)의 로컬 GoTrue·서버 세션·이메일 수신함·TOTP·조직·역할·동의 이력을 이어받았다. 기존 관리자 CMS와 작업함에 메뉴를 연결했다. 제출 이력과 법률 문서의 변경 제한은 별도 테이블에서 적용한다.
- 이관 013과 014만 추가했다. 이전 이관·개발 시드·원장·사용자 자료를 삭제하지 않았다. 테스트는 별도 임시 스키마, 무작위 시험 회원, 직접 생성한 가상 이미지로 진행했다.

## 2. 구현과 검증 범위

| 기능 | 결과 |
|---|---|
| [사업자 인증](BUSINESS_VERIFICATION.md) | 10개 상태, 버전별 신청서와 동의, 중복 확인, 소유권·운영 권한 수동 검수. 작업함 배정, 재제출, 지연 필터, 내부 메모, 결정 근거와 보호 검토 |
| [제공 기관](BUSINESS_VERIFICATION_PROVIDER.md) | 상태·진위 조회의 서버 코드와 제한 설정. 모의 응답과 수동 검수 분리. 실제 정부 조회 및 명세 확인 미완료 |
| [비공개 증빙](PRIVATE_STORAGE_POLICY.md) | 소유 조직과 제출 범위 확인, 파일 검사·재구성, AES-GCM, 60초 계정 귀속 단회 티켓. 운영 저장소·백신 미검증 |
| [개인정보](PRIVACY_DATA_INVENTORY.md) | 본인 정보·내보내기와 요청 답변, 탈퇴·선택 철회, 선정 이후 배송지 제한, [권한과 접근 감사](PRIVACY_ACCESS_CONTROL.md) |
| [보존](PRIVACY_RETENTION_POLICY.md) | 9개 유형의 보류·미리보기와 승인 시험. 실행은 격리된 미첨부 가상 증빙만 가능. 나머지 항목은 수동 검토 |
| [정책](SERVICE_POLICY_MANAGEMENT.md) | 26개 문서와 사안별 버전, 시험용 초안·승인·게시, 정확한 과거 본문, 재동의와 개정 공지, 캠페인 승인 시점 고정 |
| [광고·리뷰](REVIEW_AD_DISCLOSURE_POLICY.md) | 금지 문구, 채널 승인, 리뷰어 안내, 승인 체크. [저작권](CONTENT_USAGE_RIGHTS.md)은 작성자의 별도 허락, 만료와 철회로 관리 |

## 3. 확인한 문제와 수정

- 과거 인증 테스트는 플래그 변경만으로 캠페인을 진행했다. 조직 상태·검수 승인·활성 소유자를 함께 확인하도록 변경하고 테스트도 실제 등록증 제출과 수동 승인부터 시작한다. 등록증 외 첨부의 열람만으로 승인할 수 없도록 했다.
- 인증을 정지한 뒤 기존 캠페인 상세로 진입할 수 있는 경로를 제한했다. 신청자가 선정되기 전 URL·신청 자유 문구·상세 프로필을 차단했다. 정지 후 체험 유지와 배송지 차단을 확인했다.
- 가입과 동의 저장 사이에 문서가 개정될 수 있어 최초 대조한 버전으로 기록한다. 09-B 안내 문구를 복원하고 게시본과 제출본에 불변 트리거를 적용했다. 재동의를 보류해도 개인정보 요청·탈퇴 경로가 열리는지 확인했다.
- 기존 신청서에 첨부된 파일은 파기에서 제외했다. 미리보기 이후 보존 상태가 바뀌면 실행이 실패하고, 이미 소모한 실행 ID는 재사용할 수 없도록 검증했다. 신규 모집에 대한 중지 채널도 재검사한다.

## 4. 실행 결과

Node 24.22.3, npm 11.19.1, PostgreSQL 17.12, GoTrue v2.177.0, Chromium 156.0.8078.79에서 확인했다. 테스트 수는 여러 DB에서 반복한 검증을 포함한다. 아래 다섯 실행의 합계는 **PASS 77, FAIL 0, skipped 0, cancelled 0**이다.

| 명령 | 최종 결과 |
|---|---|
| `npm run test:auth` | 15 PASS. 실제 세션, MFA, 역할 권한, 가입, 인증·증빙, 개인정보, 보존, 정책, 두 모의 소셜 공급자와 모바일 브라우저 |
| `npm run test:pg` | 18 PASS. 격리된 네이티브 DB, 동시성, 이관·복구, 운영 경계, 보고서와 분석 |
| `npm run test:hosted` | 1 PASS. 호스팅 셸의 실제 브라우저 |
| `npm run test:infra` | 4 PASS. 환경, 저장소, 보안 경계 등 |
| 아래 기존 회귀 명령 | 39 PASS. Phase 02~08, 리워드·운영자·브랜드·리뷰어·성능·기존 브라우저 |

```bash
STAMPY_CHROME=/usr/bin/chromium node --test --test-concurrency=2 tests/{demo-rules,phase02,phase03,phase04,reviewer-migration,phase06,phase07,phase07-perf,phase08,admin-browser,business-browser,analytics-browser,reviewer-browser,phase08-browser}.test.mjs
```

[신규 HTTP 검증](../tests/auth-compliance.test.mjs)은 잘못된 번호·누락, 타 조직·무권한 관리자, 파일 크기·내용·경로·직접 접근, 티켓, 중복 점유와 업무, 보완·반려·승인·정지·취소·재인증, 보존과 동의 등 허용·거부를 모두 확인한다. [브라우저](../tests/auth-verification-browser.test.mjs)는 실제 서버에서 생성한 가입·MFA 완료 세션을 사용했다. 너비 375px에서 파일 선택, 신청, 작업 목록과 상세, 다운로드·승인, 개인정보 요청과 재동의 전후 화면을 확인했다. 별도 기존 브라우저 시험에서 가입·로그인·관리자 MFA 자체를 확인했다.

추가 PASS 항목은 typecheck, build:production, build:phase02, check:public, 별도 임시 복사본의 npm run build, 두 격리 DB의 마이그레이션, worker --once, backup:drill과 인증 서버 진단·health, Docker 웹·워커 이미지 빌드다. 백업 실습은 09-A용 별도 샘플 DB를 사용했다. 실제 증빙 저장소와 GoTrue를 함께 복원하는 운영 훈련은 포함하지 않는다.

## 5. 운영 차단과 후속 범위

- **BLOCKED**. 법령·국세청·공식 채널 문서 접근이 403으로 차단됐다. Phase 08.5 보고서와 관련 QA 기록 부재로 미해결 P0·핵심 P1이 없다고 판단할 수 없다. 기존 Docker 워커의 Chromium namespace 제한은 이번 이미지 빌드로 해소가 입증되지 않았다. 실제 PDF 검증은 호스트 Chromium에서 수행했다.
- **NOT RUN**. 국세청 실조회, 관리형 Supabase 인증·스토리지, 실제 OAuth·외부 발송, 악성코드 검사, 법률 승인, 실제 사업자 증빙과 개인정보 수집, 실주문·결제·운영 파기, 외부 CI·배포는 수행하지 않았다. 공개 문서 접근 시도, Git 원격 조회, 의존성·빌드 작업 외에 실제 업무용 외부 API를 호출하거나 가입·계약·카드 등록·유료 호출을 진행하지 않았다. main 병합과 원격 푸시도 하지 않았다.
- **상용화 보류**. [법률·운영 판단 목록](COMPLIANCE_DECISION_REGISTER.md)을 검토하고 실제 운영자 정보, 약관·고지와 신고 범위, 보존 기간, 위탁·국외 이전, 표시·재사용·환불 기준을 확정해야 한다. 백신·키 교체·저장소 권한과 통합 복원, 중복 조직 분쟁, 최고 관리자 복구, 실서비스 보안 및 공급자 검증도 남아 있다.
- **Phase 10-A는 별도 요청 시 격리 설계와 개발에 조건부 진입 가능**. `verified` 확인과 주문·결제·모집 권리 부여를 구분한다. 두 유료 플래그는 현재 항상 false다. 결제 전과 공개 직전에 유효한 조직·캠페인 상태와 주문 귀속을 재검증하고 당시 약관·가격을 고정해야 한다. 이번 단계에 Phase 10 기능은 포함하지 않았다.
