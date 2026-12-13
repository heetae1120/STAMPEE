# 호스팅 리허설

기준은 Linux 컨테이너와 HTTPS 역방향 프록시다. 실제 배포는 승인 전까지 중단한다.

1. `npm ci && npm run typecheck && npm run build:production && npm run check:public`을 실행한다. 공개 데모는 별도 작업 사본에서 npm run build로 확인한다. 이 명령은 추적 중인 Pages 파일도 재생성한다.
2. `docker build -t stampy:web .`과 `docker build --target worker -t stampy:worker .`로 만든다. 사내 CA가 필요한 빌드는 신뢰된 CA 번들 경로를 `--secret id=proxy_ca,src=/etc/ssl/certs/ca-certificates.crt`로 제공한다. 비밀값은 이미지에 복사하지 않는다.
3. [변수표](ENVIRONMENT_VARIABLES.md)에 따라 격리된 staging을 준비한다. API와 작업자 풀 크기의 합에 인스턴스 수, 이관 및 관리 연결 여유를 포함한다. DB 인증서 이름과 발급자를 검증한다. [마이그레이션](POSTGRESQL_MIGRATION_GUIDE.md)과 복구 리허설을 먼저 완료한다.
4. 웹 시작 명령은 npm start, 작업자는 npm run worker다. 승인된 격리망에서만 3000 포트를 프록시에 연결한다. 외부 HTTP는 HTTPS로 전환한다. 들어오는 Host를 APP_BASE_URL의 호스트로 고정하고 동일 출처 경로를 보존한다. 상태 검사는 scripts/health.mjs 또는 GET /api/v1/health에서 status=ok, database=1, mode=staging을 확인한다.
5. /, /experiences, /my, /business, /admin 새로고침, 개발 API 404, 쓰기 401 또는 403, 지도 대체 목록, 작업자 이력과 PDF 본문을 점검한다. Chromium 샌드박스를 지원하는 비루트 호스트가 필요하다. 현재 Docker에서 PDF 프로세스가 차단되어 이 단계는 미통과다.
6. 오류 시 새 작업자를 멈추고 이전 호환 이미지로 되돌린다. DB 역변환이나 기존 자료 덮어쓰기를 자동화하지 않는다. 새 DB 복구 검증 후 승인된 전환만 수행한다.

.github/workflows/infra.yml은 수동 실행형 검증이다. 원격 실행 전에 Actions 사용 한도와 비용을 확인한다. 배포·운영 이관·자동 푸시 단계는 없다.
