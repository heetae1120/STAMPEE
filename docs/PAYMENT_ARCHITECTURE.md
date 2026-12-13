# 결제 경계

`paymentGateway`는 prepareCheckout, confirmPayment, lookupPayment, cancelPayment, normalizePaymentStatus, verifyWebhook, reconcilePayment를 제공한다. 비활성일 때는 모드만 반환한다. 기존 어댑터 계약의 SIMULATED 응답은 승인 증거로 사용하지 않는다.

- MOCK은 로컬 test와 네이티브 PostgreSQL을 요구한다. `simulated_pg`의 별도 커밋으로 승인 이후 내부 쓰기 실패를 재현한다. 운영 모드와 외부 키가 있는 설정은 거부한다.
- TEST는 staging의 HTTPS, 시험 키 두 개, 공급자, 명시적 시험 승인과 활성 플래그를 모두 확인한다. 서버 전용 Secret으로 공식 호스트에 요청한다. 전송 대역을 사용한 형식 검증까지 수행했다.
- PRODUCTION은 승인 경로가 없다. 운영 키가 존재해도 활성화되지 않는다.

요청 시 캠페인, 주문, 결제를 순서대로 잠근다. `AfterCommit`으로 승인 의도를 보존한 뒤 트랜잭션 밖에서 공급자를 부른다. 승인 작업 UUID와 환불 UUID가 재시도 식별자다. 최종 쓰기 트랜잭션은 승인액·시점, 쿠폰, 구매 권리, 알림을 함께 반영한다. 승인 후 내부 장애는 [조회 복구](PAYMENT_STATE_MACHINE.md)로 처리한다.

실제 회신의 계약과 검증 조건은 [Toss 등록 가이드](TOSS_PAYMENTS_SETUP_GUIDE.md)를 따른다.
