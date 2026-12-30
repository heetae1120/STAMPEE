# STAMPEE 회원 전용 DB 준비

이 절차는 새 Supabase 프로젝트에서만 사용한다. 기존 시험 데이터와 계정, 발송 기록, 증빙 파일은 옮기지 않는다. 설치가 끝나도 가입·모집·결제는 열리지 않는다.

## 대상 확인

1. 새 조직의 Free 요금제, 프로젝트 생성 비용 0, 서울 리전을 확인한다. 기존 프로젝트를 이전하거나 복제하지 않는다. 대시보드에서 새 프로젝트 이름과 참조 ID를 대조한다.
2. 새 프로젝트에서 Supabase 자체 공개 가입과 익명 로그인을 끄고 이메일 확인은 유지한다. STAMPEE는 [서버에서 가입을 처리](AUTH_ARCHITECTURE.md)한다. 안내 서버에는 DB 주소와 키를 추가하지 않는다.
3. 별도 관리 환경에서 아래 설정만 사용한다. 명령 끝의 PROJECT_REF는 대시보드에서 확인한 새 프로젝트 ID로 바꾼다. 비밀번호 및 연결 문자열은 명령줄, 채팅, 파일, 로그에 남기지 않는다.

| 이름 | 값 |
|---|---|
| APP_ENV | production |
| APP_BASE_URL | https://stampee.co.kr |
| SUPABASE_URL | https://PROJECT_REF.supabase.co |
| DATABASE_SCHEMA | stampy |
| DATABASE_SSL_MODE | verify-full |

## 빈 DB 검사와 설치

1. 관리자 비밀 저장소에서 STAMPEE_SETUP_URL에 새 프로젝트 postgres 사용자의 직접 연결 또는 Session pooler URI를 제공한다. 포트 5432, DB 이름 postgres, 쿼리 매개변수 없이 사용한다. DATABASE_URL은 비워 둔다.
2. `node scripts/kr13-database.mjs check PROJECT_REF`를 실행한다. EMPTY_ONLY는 읽기 전용 확인 결과다. 기존 스키마·실행 역할·사용자 테이블·회원·버킷·파일이 발견되거나 검사 권한이 없으면 멈춘다. 원인을 확인하고 기존 자료는 삭제하지 않는다.
3. 승인한 최초 설치 작업에만 APPROVE_MIGRATION을 production으로 지정하고 `node scripts/kr13-database.mjs install PROJECT_REF`를 실행한다. 잠금을 얻은 뒤 빈 DB를 다시 확인한다. 전용 스키마, 실행 역할, 전체 이관과 RLS 권한을 한 트랜잭션에서 처리한다. INSTALLED_LOCKED가 정상이다. 중단 시 대상과 이관 기록을 확인하고 이미 설치된 곳에 재시도하지 않는다.
4. 보호된 관리자 세션에서 psql의 `\password stampy_runtime`으로 신규 역할의 비밀번호를 따로 설정한다. 설치 명령은 비밀번호를 생성하거나 출력하지 않는다. 관리자 연결을 닫고 STAMPEE_SETUP_URL과 APPROVE_MIGRATION을 제거한다.
5. DATABASE_URL에 같은 프로젝트의 stampy_runtime 전용 연결을 지정한다. `node scripts/kr13-database.mjs verify PROJECT_REF`는 실제 역할, RLS, 이관 체크섬, 운영 환경과 시험 이력을 읽기 전용으로 검사한다. RUNTIME_VERIFIED를 확인한다.
6. 새 프로젝트의 Storage에 stampy-private 버킷을 비공개로 생성한다. [운영 전환 절차](KR_STAGE_12.md)에 따라 Auth 설정과 관리 권한, 비공개 버킷을 다시 확인한다. AUTH_ADMIN_ACCESS 실패 시 프로젝트와 서버 키 권한을 대조한다. 일반 가입을 켜서 해결하지 않는다.

## 검증 범위

`node --test tests/kr13-database.test.mjs tests/kr12-provider-check.test.mjs`는 외부 연결 없이 대상 검사, 설치 실패 시 전체 취소, 재설치 거부, 제한 권한, Auth와 Storage 검사 순서를 재현한다. 실제 회원 공개 전에는 별도로 운영 정책 게시·승인, 관리자 MFA, 복원 훈련, 가입 메일, 제공사 검수와 작업자 상태를 확인한다.
