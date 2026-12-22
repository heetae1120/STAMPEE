# 로컬 백업 및 복구

[6단계 033·034 → 035 이관과 복원](KR_STAGE_6_RECHECK.md)은 `npm run test:cutover`로 재현한다. [접수 차단과 재로그인](FINAL_RECOVERY_DRILL.md)은 `npm run test:commercial-e2e`에 포함된다. 두 훈련 모두 로컬 합성 데이터에 한정한다.

[로컬 PG](POSTGRESQL_MIGRATION_GUIDE.md)를 시작한 전용 셸에서 npm run backup:drill을 실행한다. scripts/backup-drill.mjs는 무작위 접미사의 두 새 DB를 생성한다. 가상 캠페인·승인·재고·원장을 넣고 pg_dump -Fc 결과를 .stampy-local/backups에 0600, 독점 생성으로 저장한다. pg_restore는 신규 대상에서만 실행한다. DB와 덤프는 기존 파일을 덮어쓰지 않는다.

수동으로 반복할 때 SOURCE에는 로컬 실습 원본, TARGET에는 존재하지 않는 새 stampy_test_ 이름, FILE에는 새 비공개 경로만 지정한다.

```bash
set -e -o noclobber
umask 077
docker compose exec -T db pg_dump -U postgres -Fc "$SOURCE" > "$FILE"
docker compose exec -T db createdb -U postgres "$TARGET"
docker compose exec -T db pg_restore -U postgres --single-transaction --exit-on-error --no-owner -d "$TARGET" < "$FILE"
```

덤프는 전체 DB를 담지만 비교 범위는 이관 대상 60개 테이블 건수와 별도 버전·체크섬, 계정별 원장 합계, 품목별 재고 및 이동 합계, 감사 이벤트 ID 요약이다. 임시 세션·큐·환경 표는 이관 비교에서 제외한다. 전체 바이트 동일성을 의미하지 않는다. 복구 DB로 API를 띄워 캠페인 목록도 확인한다. 스냅샷 비교 중에는 다른 쓰기를 막는다.

운영에서는 백업 암호화·보존·접근권한·복구 목표 시간을 승인받는다. Supabase 선택 시 실제 계약의 자동 백업, 시점 복구, 다운로드와 리전 범위를 확인한다. DB 덤프와 별개로 Storage 객체, 정책, 키 버전과 호스팅 설정의 복구 방안을 준비한다. 직접 연결에서 호환 버전 도구로 백업하고 새 격리 프로젝트로 복구한다. 발송·결제·작업자를 중지한 상태에서 권한·개인정보·원장·감사를 검증한 뒤 승인된 시점에 전환한다.
