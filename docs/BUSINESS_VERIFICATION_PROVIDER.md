# 사업자 조회 어댑터

[구현](../server/compliance/provider.mjs)은 수동 검수 화면의 명시적 조회 요청에서만 동작한다. 가입·신청·승인·워커에서 자동 호출하지 않는다.

| 선택 | 동작 |
|---|---|
| disabled 또는 불완전한 설정 | 기본값. 조회 버튼 비활성, 직접 요청은 503 NOT_CONFIGURED. 수동 검수 가능 |
| mock | hosted가 아닌 test에서만 mock_active 또는 mock_match. 화면에 모의 응답으로 표시 |
| nts | hosted staging, BUSINESS_LOOKUP_PROVIDER=nts, NTS_LOOKUP_ENABLED=true, 서버 비밀 NTS_SERVICE_KEY 필요. 실제 검증 전 비활성 유지 |

국세청 공공데이터포털 [사업자등록정보 진위확인 및 상태조회](https://www.data.go.kr/data/15081808/openapi.do)용 후보 계약이다. 2026-12-13 공식 문서가 프록시 403으로 차단되어 최신 명세·신청 조건을 재확인하지 못했다. 등록, 키 발급, 외부 전송 및 실조회는 수행하지 않았다.

- api.odcloud.kr의 /api/nts-businessman/v1/status 는 등록번호 한 건을 b_no 배열로 보낸다. 01/02/03 응답을 active/paused/closed로 분류한다.
- /validate 는 businesses 배열에 b_no, start_dt, p_nm, b_nm을 넣는다. 개업일 누락은 거부한다. valid 01/02를 match/mismatch로 해석한다. 일치하더라도 위임·대표 권한은 수동 확인한다.
- 서버 POST, 리다이렉트 금지, 5초 제한이다. 번호 불일치·예상 외 코드는 unknown, 시간 초과는 timeout, 통신·HTTP 실패는 unavailable이다. 원문이나 키를 로그에 복사하지 않는다. 재조회는 담당자가 직접 요청한다. 조직과 차수별로 조회 시각·담당자·공급자·방식·정규화 결과를 기록한다. 휴폐업 응답은 자동 정지 또는 보상 취소로 이어지지 않는다.

연결 전 제공 기관에서 최신 경로와 본문 필수값, 날짜 형식, serviceKey 인코딩, 오류 코드 및 한도·비용·보존·재제공 조건을 확인한다. URL 쿼리를 기록하는 프록시·오류 수집기를 점검한다. 제공 근거, 위탁·제3자 제공 구분 및 고지, 허용 시험 데이터와 비용을 승인받고 격리된 staging에서 계약 테스트를 다시 실행한다. 현재 테스트는 대체 전송 함수로 응답 처리를 검증한다.
