# 국내 상용화 2단계용 Codex 요청문

## 기존 1~7단계가 포함된 작업본에서 이어가기

```text
STAMPY 국내 상용화 2단계의 캠페인 운영을 최신 회원 서버와 함께 재검증해줘.
feature/kr-stage-1-members-recheck의 로컬 커밋과 작업 상태를 먼저 확인하고 이 변경을 포함하는 작업본에서 별도 브랜치를 만들어줘.
README.md, AGENTS.md, DESIGN.md, docs/SERVICE_DESIGN.md, docs/LAUNCH_ROADMAP.md,
docs/KR_STAGE_1_REPORT.md, docs/KR_STAGE_2_REPORT.md, docs/BUSINESS_WORKFLOW.md,
docs/CAMPAIGN_STATE_MACHINE.md, docs/JOURNEY_PREVIEW.md를 읽어줘.

기존 React 화면과 API를 재사용해. 3600번 회원 서버와 Pages 데모는 보존하고 3500번 통합 실습과 데이터를 섞지 마.
격리 DB에 MFA 운영자, 브랜드 두 조직과 체험단 세 명을 만들고 독립 브라우저로 같은 공고를 검증해줘.
미인증 브랜드의 초안과 공개 차단, 수동 인증, 모집글 보완·승인, 전액 할인 0원 주문과 권리 소진,
모집 시작·마감, 동시 신청·중복·취소, 후보 비교·최종 선정과 정원, 체험 완료, 리뷰 보완·재승인,
보상 중복 방지와 성과 보고서를 확인해줘. 타 회원·조직 접근 차단과 재시작 후 기록도 확인해줘.
npm run test:members, npm run test:campaigns와 변경 범위 회귀를 실행하고 오류를 수정한 뒤 다시 검증해줘.
실제 발송·결제·외부 서비스 연결·운영 배포·main 병합은 보류해줘. 기존 데이터와 이관 SQL은 보존해줘.
성공·실패·미검증과 실행 방법, 남은 출시 조건을 한국어로 보고하고 로드맵을 갱신해줘.
```

## 최초 1단계 브랜치용 요청문 보관본

```text
STAMPY 국내 상용화 2단계인 캠페인 운영 검증을 진행해줘.

feature/kr-stage-1-members의 최신 커밋과 로컬 작업을 확인하고 별도 작업 브랜치를 만들어줘.
README.md, AGENTS.md, DESIGN.md, docs/SERVICE_DESIGN.md, docs/LAUNCH_ROADMAP.md,
docs/BUSINESS_WORKFLOW.md, docs/CAMPAIGN_STATE_MACHINE.md, docs/JOURNEY_PREVIEW.md를 먼저 읽어줘.

기존 회원 서버의 로그인·프로필과 현재 캠페인·신청·검수 API를 대조해 끊긴 부분을 찾아 수정해줘.
빈 격리 DB에서 브랜드 두 조직, 체험단 두 명 이상, MFA 운영자를 독립 브라우저로 사용해줘.
미인증 브랜드 초안, 수동 검증, 보완·승인, 공개 권리, 모집 시작·마감, 신청·취소,
정원과 중복 신청, 후보 제출·최종 선정, 체험 완료, 리뷰 보완·재제출·승인, 보상과 보고서를
같은 공고로 검증해줘. 타 조직과 회원의 비공개 정보 차단, 재시작 후 기록 유지도 검증해줘.

members:start는 결제·소셜 비활성으로 유지해줘. 공개 권리가 필요한 검수는 격리한 journey 환경에서
기존 100% 승인 쿠폰과 0원 주문을 사용해줘. 실결제나 임의 권리 지급은 금지해.
기존 회원·공고·원장과 정적 데모, React 화면과 디자인을 유지해줘. 데모 자료를 자동 이전하지 마.
MFA나 검수 절차를 우회하지 말고 실제 개인정보, 외부 서비스 연결, 실메일, 운영 배포와 main 병합은 제외해줘.

기존 회귀와 npm run test:members를 재실행하고 필요한 브라우저 검사를 추가해줘.
발견한 오류를 수정하고 처음부터 재검증한 뒤 성공·실패·미실행 건수, 직접 확인 순서와
남은 출시 차단 사항을 한국어로 정리하고 로드맵을 갱신해줘.
```
