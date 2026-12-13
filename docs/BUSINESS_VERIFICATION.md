# 사업자 인증과 조직 권한

09-C의 승인 주체는 STAMPY 검수 담당자다. 테스트에서는 모의 자료만 사용하며 정부나 실사업자의 확인 결과로 표시하지 않는다. 조직 생성, 조직 운영 권한, 매장의 지도 노출 승인, 모집 구매 권리는 서로 별도다.

## 재현 순서

[인증 실습](AUTH_PROVIDER_GUIDE.md)으로 로컬 서버와 PostgreSQL을 시작한다. [관리자](ADMIN_AUTHENTICATION.md)는 초대를 수락하고 TOTP 인증을 마친다. 서로 다른 브라우저 프로필을 사용한다.

1. 브랜드로 가입하고 이메일을 확인한 뒤 조직을 만든다. 소유자가 /business/verification 에서 모의 PNG 또는 JPEG를 먼저 업로드한다. 조직원은 연결된 조직의 캠페인 업무만 맡는다.
2. 개인사업자·법인 구분, 등록번호, 상호·대표자·주소·업태·종목, 담당자와 업무 연락처, 조직 운영 권한의 근거를 입력한다. 개업일은 진위 확인 시에만 필요하다. 번호는 10자리 형식과 검증 숫자를 검사한다. [가상 입력 생성기](../tests/helpers/compliance.mjs)를 참조한다.
3. 신청서를 저장하고 해당 차수의 필드, 첨부 목록, 사업자 정보 처리 안내 버전을 확인하고 제출한다. 초안도 기본 필드를 모두 채워야 한다. 제출에는 등록증이 필수다. 이전 차수의 자료와 동의 시각을 보존한다.
4. /admin/inbox 에서 사업자 인증을 골라 담당자를 배정한다. /admin/verification 에서 일자(KST)·유형·상호·정확한 번호·담당자·상태·48시간 지연으로 검색한다. 업무함 자체의 지연 판정은 기존 플랫폼 설정을 따른다.
5. 검수 시작 후 이번 제출분의 등록증을 직접 내려받아 확인한다. 명칭·주소·대표자와 담당자의 위임 근거, 중복 점유를 검토한다. 근거가 부족하면 보완을 요청한다. 내부 메모와 보호 검토 기록은 신청자에게 공개하지 않는다. 결정 사유에 원문 개인정보를 복사하지 않는다.
6. 소유자는 보완 사유를 확인하고 변경 내용을 다시 저장·제출한다. 신청 조직을 키로 작업함에 한 번만 나타난다. 처리와 배정은 독립적이며 배정만으로 인증되지 않는다.

## 전이 및 효력

| 현재 상태 | 허용 전이 |
|---|---|
| not_started, draft, needs_revision, rejected, reverification_required | 저장하면 draft, 저장한 차수만 submitted 가능 |
| submitted | start → under_review |
| under_review | revise → needs_revision, reject → rejected, approve → verified |
| verified | suspend → suspended, revoke → revoked, recheck → reverification_required. 소유자의 변경 확인 후 다시 draft 가능 |
| suspended | revoke 또는 recheck |
| revoked | 운영자 recheck 후에만 재신청 |

서버는 세션 소속·소유자와 행 잠금, 변경 번호 version, 신청 차수 revision을 검사한다. 신청 시 번호의 HMAC에 유일 제약이 적용된다. 동일 번호의 다른 조직은 제출을 중단하고 고객지원 또는 기존 조직 소유자의 이메일 초대를 이용한다. 자동 병합하지 않는다. 최초 신청 반려 시 점유 해제, 승인 정보 변경 시 기존 점유는 새 승인까지 보수적으로 보호한다. 도용·분쟁·장기 미처리 점유 해제는 운영 결정이 필요하다.

승인에는 이번 제출 후 해당 검수자의 등록증 접근 이력과 세 확인 항목이 필요하다. 검수·업무 이력은 [스키마](DATABASE_SCHEMA.md)와 [API](API_SPEC.md)에 연결된다. 상태가 정지·취소되거나 재검수가 시작되면 참여자 보호 업무를 구성한다. 캠페인·보상·분쟁을 삭제하지 않는다. 진행 업무와 보상 이행을 확인한 뒤 사유를 남기고 resolve 처리한다.

## Phase 10 계약

GET /api/v1/business/entitlement 는 현재 조직만 평가한다. verified에는 활성 소유자와 organization_checks 및 verification_cases 양쪽의 승인이 필요하다. canRunTest는 test 서버의 검증된 조직에 한정한다. canPurchase와 paidPublication은 항상 false다. 실제 결제·주문 API는 없다. 10에서 가격·주문·결제 유효성, 조직·캠페인 귀속, 환불·중복 사용을 서버에서 검증한 후 공개 전이와 예약 공개 실행 시점에 모두 재확인해야 한다. 브라우저가 보낸 인증 상태나 권리를 신뢰하지 않는다.

[공급자](BUSINESS_VERIFICATION_PROVIDER.md) · [증빙](PRIVATE_STORAGE_POLICY.md) · [운영 결정](COMPLIANCE_DECISION_REGISTER.md)
