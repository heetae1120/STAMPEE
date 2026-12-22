# Phase 11-B 운영 검수 결과

[화면·API·테이블 인벤토리](PHASE_11_INVENTORY.md)와 [명령 및 동선 A~H](FINAL_E2E_REPORT.md)를 대조했다. IMPLEMENTED는 구현 확인, LOCAL_VERIFIED는 격리 실행, MOCK_VERIFIED는 대역 검증이다. 외부 SANDBOX_VERIFIED와 LIVE_VERIFIED는 각각 0건이다. 표에 나열한 모든 경로의 모든 분기를 직접 조작하지는 않았다.

| 범위 | 분류 | 근거 및 미검증 부분 |
|---|---|---|
| Phase 01 데모와 02~05 캠페인·신청·선정·리뷰·지원·지도 | LOCAL_VERIFIED | PGlite, 로컬 PostgreSQL과 Chromium의 기존 동선. 실제 외부 지도·주소·개인 기기 권한은 보류 |
| Phase 06 관리자 | LOCAL_VERIFIED | 역할별 업무함, 심사, 콘텐츠, 설정 버전, 권한·감사·자동화. 금전과 계정의 민감 동작은 별도 권한 적용 |
| Phase 07 집계·보고·보상 | LOCAL_VERIFIED | KST 지표, 비교·비용·품질, CSV, 호스트 PDF, 교환·재고·환급. 배포 대상 PDF는 BLOCKED |
| Phase 08 화면·디자인과 08.5 사후 검수 | PARTIAL | 모바일·데스크톱 회귀와 27경로 7너비. 당시 수동 확인 이력, 실제 기기와 독립 접근성 검사는 미확인 |
| 09-A 인프라 | LOCAL_VERIFIED | 로컬 PostgreSQL, PGlite 이전, 큐·워커와 복원 훈련. 이관 001~018 보존, 019~021 추가. 관리형 데이터 복구는 대기 |
| 09-B 회원·세션·관리자 MFA | LOCAL_VERIFIED | 실제 로컬 GoTrue와 로컬 메일함, MFA·권한 회수. 소셜은 MOCK_VERIFIED. hosted 공개 가입과 production 인증은 차단 |
| 09-C 사업자·개인정보 | LOCAL_VERIFIED | 수동 승인, 조직 격리, 증빙 접근, 요청·재동의·보존 훈련. 국세청은 MOCK_VERIFIED. 실제 위탁·파기는 미승인 |
| 10-A 가격·옵션·쿠폰 | LOCAL_VERIFIED | 서버 견적, 마지막 쿠폰, 주문 스냅샷과 유효기간. 운영 공급 조건은 미정 |
| 10-B·C 주문·권리·환불·대사 | MOCK_VERIFIED | 실 PostgreSQL에서 승인·중복·복구·과다환불·정산 차이 검사. 계약 PG와 실제 정산은 BLOCKED |
| 11-A 검색·동의·전환·분석 | LOCAL_VERIFIED | [구현 범위](PHASE_11_A_REPORT.md). 외부 분석은 MOCK_VERIFIED, 실제 채널 활성화는 DEFERRED |
| 11-B 상태·중단과 복구 | LOCAL_VERIFIED | 진단 권한, 신규 요청 중단 중 주문 확인·복구와 환불, 원장 무결성과 작업 재처리. 운영 Sentry 전송은 NOT_IMPLEMENTED |

## 운영 경로

`/admin/inbox`와 기존 심사·정책·보상·매출·주문·감사 화면을 유지했다. `/admin/operations`에 최근 MFA와 settings.read를 적용했다. DB 이관, 최근 워커 시각, 작업별 상태·최근 실패 코드, 이메일 요청 수, 결제·인증 모드, 대사·잔액·재고 경고와 외부 설정 유무를 표시한다. 공급자 가용성이나 이메일 도달률은 측정하지 않는다. `/admin/settings`의 신규 가입·모집·주문·결제·선택 분석 중단과 점검 안내를 검증했다. 리워드 교환은 기존 설정을 사용한다. 관리자 화면에서 실제 결제를 열거나 비밀을 편집할 수 없다.

작업자는 `server/queue.mjs`의 트랜잭션 잠금과 SKIP LOCKED를 사용한다. 시간 기반 lease는 사용하지 않는다. 장애 시 저장점 복원, 두 소비자의 동시 처리, 재시도와 실패 격리를 검사했다. 메일 요청, 알림·재고 경고, 예약 모집과 콘텐츠 발행, PDF 및 거래 복구는 각각 큐·운영 집계·주기 작업으로 나뉜다. `server/jobs.mjs`, `server/worker.mjs`와 `server/commerce/tick.mjs`를 참고한다. 모든 업무를 독립 워커로 실행한 것은 아니다. 마케팅은 로컬 트랜잭션 기록만 사용한다. 미승인 파기·실제 메일·광고 송신은 실행하지 않았다.

## 리워드 잔여 범위

- 상품별 재고와 이동 이력, 1인 한도, 승인별 스탬프·스티커, 교환 비용과 내부 단가 스냅샷, 취소와 환급, 예산·원가 집계를 유지했다. 캠페인 참여 조건과 교환 당시 조건 기록은 존재한다.
- 전체 스탬프 지급 정책의 세분화된 버전·소멸·기존 혜택 보호는 PARTIAL이다. 자동 소멸을 켜지 않았다. 정책 확정과 약관 공지, 공급·재고 책임과 비용 승인이 필요하다.
- 옵션별 재고, 배송형 리워드의 주소·보관·파기, 제휴사 사용 처리, 관심 리워드 전용 저장은 NOT_IMPLEMENTED다. 캠페인 배송과 캠페인 찜은 별도 기능이다. 초기 디지털 상품 우선 운영은 [사업 결정](BUSINESS_DECISIONS.md) 후보이며 위 확장은 DEFERRED다. 현금 환전은 제공하지 않는다.

## 남은 차단

[PDF 작업자](PDF_WORKER_VALIDATION.md)와 [토스 계약](FINAL_SERVICE_SETUP_GUIDE.md#결제와-정산) P1이 남아 있다. [보안](FINAL_SECURITY_REPORT.md), [성능·접근성](FINAL_PERFORMANCE_REPORT.md), [결함 대장](PHASE_11_BUG_REGISTER.md)과 [복원·권한·거래 동선](FINAL_E2E_REPORT.md)의 한계를 반영해 출시 승인을 보류했다.
