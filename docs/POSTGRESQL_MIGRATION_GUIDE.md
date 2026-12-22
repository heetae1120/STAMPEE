# PostgreSQL 적용과 이전

Node 24, Docker Compose v2, Chromium과 Poppler 도구를 준비한다. 저장소 루트에서 아래 블록을 같은 Bash 셸로 실행한다. Compose는 루프백 55432에 개발 실습용 PostgreSQL 17을 노출한다. **tmpfs라 DB 컨테이너가 멈추면 데이터가 사라진다.** 영구 개발은 PGlite 또는 별도 로컬 PG를 사용한다.

```bash
npm ci
export APP_ENV=test STAMPY_CHROME=/usr/bin/chromium
export LOCAL_PG_PASSWORD="$(openssl rand -hex 24)"
export DATABASE_URL="postgresql://postgres:$LOCAL_PG_PASSWORD@127.0.0.1:55432/stampy_test"
docker compose up -d --wait db
npm run db:migrate
npm run build:production
npm run test:pg
npm run test:hosted
npm run worker -- --once
npm run backup:drill
```

다시 접속할 때는 같은 셸의 암호를 사용한다. 별도 개발 DB는 `docker compose exec -T db createdb -U postgres stampy_development`로 한 번 만들고 APP_ENV와 URL의 DB 이름을 함께 바꾼다. 개발·테스트의 시작 스크립트는 예시 계정을 생성한다. 실제 운영 정보는 입력하지 않는다.

## 호환성 및 권한

- server/db.mjs의 체크섬 이력과 001~009 SQL을 유지한다. 010은 큐, 011은 환경 바인딩이다. native는 트랜잭션 advisory lock으로 마이그레이션을 직렬화한다. 기존 파일 수정 시 거부한다. 전체 적용 실패 시 롤백한다.
- pg.Pool에서 한 클라이언트를 빌려 BEGIN부터 COMMIT 또는 ROLLBACK까지 유지한다. SQL의 $1 바인딩, UUID 배열, JSONB, timestamptz, bytea, 행 잠금과 고유 제약은 그대로 쓴다. pg의 bigint와 numeric은 문자열일 수 있어 개수는 int, 원장은 text로 비교한다. HTTP 시각은 ISO, PDF는 Buffer다. 제약 위반 23503·23505, 동시 요청과 append-only 트리거를 검증한다.
- 먼저 빈 전용 DB에서 승인된 이관 계정으로 실행한다. 호스팅은 APPROVE_MIGRATION을 별도 단발성 작업에만 지정한다. 런타임 계정은 DDL 없이 필요한 SELECT 및 제한된 작업자 DML만 부여한다. public 스키마에 외부 역할 CREATE를 허용하지 않는다. Supabase Data API 노출과 anon/authenticated 권한을 차단하고 RLS·권한 검수를 마칠 때까지 공개하지 않는다.
- 환경 전환으로 같은 DB를 재사용하지 않는다. 첫 호스팅 바인딩은 기존 계정이 있으면 차단하며 002의 미가격 상품은 비활성화한다. 승인된 스티커 정의는 sticker_defs에, 카탈로그와 설정은 버전 행과 함께 별도 검토 후 추가한다. 개발 시드는 이관하지 않는다.

## 소규모 이관 리허설

원본 서버를 정지하고 사본을 사용한다. PGlite 파일 열기는 기존 마이그레이션도 수행한다. 최신 버전의 신뢰된 로컬 DB만 사용한다.

```bash
node scripts/data.mjs inspect
node scripts/data.mjs export .stampy-local/transfer.json
docker compose exec -T db createdb -U postgres stampy_test_copy
export DATABASE_URL="postgresql://postgres:$LOCAL_PG_PASSWORD@127.0.0.1:55432/stampy_test_copy"
npm run db:migrate
node scripts/data.mjs dry-run .stampy-local/transfer.json
node scripts/data.mjs import .stampy-local/transfer.json
```

PGlite가 원본이면 첫 두 명령에 DATABASE_URL을 빼고 APP_ENV=development, STAMPY_DB_DIR에 복사본 경로를 지정한다. 대상은 APP_ENV=test만 허용한다. 스냅샷은 메모리에 올리며 세션, 큐, 알림 작업 목록, 이메일 outbox와 환경 바인딩을 제외한다. 설정 기본 행이 다르면 수동 검토까지 중지한다. FK 순서대로 삽입하고 PK·고유 제약, 버전, 개수, 음수 잔액, 재고 이동 합계, 감사 ID 요약을 확인한다. dry-run은 동일 검증 후 롤백한다. 운영 일괄 import는 지원하지 않는다.
