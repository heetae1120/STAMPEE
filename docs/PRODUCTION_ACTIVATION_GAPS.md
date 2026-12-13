# 11.5-C 운영 전환 차이

분류 1은 설정 작업, 2는 구현 후 외부 시험, 3은 계약·승인 후 코드 변경, 4는 사용자 승인 전 차단, 5는 선택 미구현을 뜻한다. 번호를 함께 적은 행은 각 조건을 모두 충족해야 한다. **외부 시험 완료 행은 없다.** 계약과 요금은 [등록 관리표](EXTERNAL_SERVICES_FINAL_REGISTER.md)에 연결한다.

|기능|분류·코드|지금 확인한 범위|해제 전 할 일|
|---|---|---|---|
|공식 도메인·HTTPS|1·2, config|형식·동일 origin|명의·TLS·DNS·callback·HSTS 확인|
|운영 PostgreSQL|2, postgres/db|네이티브 PG17, 환경 바인딩, 신규 DB, 연결 중단·복원|호스트 리전·TLS·풀·권한·복구와 빈 프로젝트 확인|
|인증|2·4, auth/provider|GoTrue와 실패 대역, 관리자 MFA|공급자 직접 가입 경로 폐쇄, 이메일 검증·복구·정책·로그 확인, 승인 코드 변경|
|공개 가입|3·4, auth/index|로컬 가입·온보딩. 실제 환경에서 정책 차단|최신 약관 초기화와 법적 고지, 가입·메일·인증 별도 승인|
|사업자 증빙|2·4, storage/compliance|암호화·소유권·티켓, private API 대역|버킷 ACL, 서버 키, 복원·파기 실증과 승인|
|인증·거래 메일|2·3·4, delivery|인증 링크 로컬 outbox 및 발송 결과 대역. 주문은 앱 알림과 held 기록|발신 검증, 실제 수신·반송, 거래 작업자 연결·재시도와 동의 검토. 과거 held 소급 발송 금지|
|카카오·네이버|2·4, auth/social|각 Mock OAuth와 연결 충돌·재생 방지|각 공급자 심사·PKCE·callback·해제 후 개별 승인|
|지도|2, config·지도 로더|공개 Key ID 설정과 실패 대체 목록|사용량·허용 도메인·실제 SDK 확인. 미선택 시 키와 provider 미설정|
|국세청|2·3·4, compliance/provider|주입 대역, 수동 승인|약정 필드와 키 형식 확인 후 외부 호출 연결. 조회만으로 승인하지 않음|
|PG 어댑터|3·4, commerce/gateway·webhook|합성 TEST 계약, Mock. 네트워크 경로 OFF|P1-02-A 명세 확정 후 TEST 전송만 검토. B는 계약 상점 시험|
|운영 구매·권리|3·4, orders·payments|서버 재계산과 승인 후 권리 발급, 경쟁·복구|운영 모드 허용 목록·실제 청구·캠페인 권한·거래 알림 별도 구현과 승인|
|운영 환불·대사|3·4, refunds·finance|부분·전액·잔액 예약, 취소 상태 복구와 내부 정산|취소·세금·미달 규칙, 실제 파일 매핑, 운영 조회·복구 전용 접근과 대사 검증|
|GA4·GTM|3·4, marketing-providers|선택 분석과 오프라인 payload, GTM 우선|승인 후 태그 로더·동의 갱신·중복·철회 확인. 기본 비활성|
|Meta Pixel·CAPI|3·4, 같은 모듈|공통 event_id와 가짜 수신자, 재시도 실패|외부 SDK·서버 전송, 철회·삭제·보관·국외 이전 검토|
|Sentry|5, providers·config|DSN 존재 점검과 로컬 오류 로그|호스트 경보와 장애 통지가 충분하면 SDK 생략 가능. 도입 시 PII·세션·본문·URL 제외 후 시험|
|검색 소유권|1·2·4, search|메타·robots·sitemap·색인 제한|공식 도메인과 각 도구의 검증·검색 허가 확인|
|PDF|2·4, reports·worker-paged|격리 로컬 Docker와 저장본 다운로드|대상 호스트·폰트·메모리·동시성·장애 시험. 기존 Chromium 이미지는 보류|

## 코드 전환 경계

`server/activation.mjs`의 기능별 허가는 모두 꺼져 있다. 외부 인증과 메일·증빙·소셜은 해당 코드 검토가 필요하다. PG와 사업자 조회는 전송 함수의 시험 대역만 받는다. 광고 전송 경로와 Sentry SDK는 설치되어 있지 않다. 운영 결제 허용에는 gateway 한 곳 외에도 buyer, 권리 발급, 워커 tick, 분석·정산과 운영 UI의 환경 제한 검토가 필요하다. 단일 설정으로 전체 상용 기능을 열지 않는다.

발송 기록은 queued → sending → local, accepted, failed 또는 unknown으로 남는다. accepted는 공급자 요청 접수 상태다. 도착이나 열람을 뜻하지 않는다. payment는 held로 보관한다. `notifyBuyer`는 비활성 전환 지점이며 실제 스케줄러가 없다. 결과 불명과 장기 sending은 관리자 상태에서 점검하고 공급자 확인 전 재전송하지 않는다. 실제 전송 PII는 비밀 저장소와 보존 정책 검토 후에만 다룬다.
