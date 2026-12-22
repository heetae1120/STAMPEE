# PostgreSQL 작업자

공유 PG에서 npm run worker를 실행한다. 한 번만 확인할 때는 npm run worker -- --once를 쓴다. PGlite는 단일 개발 서버 안에서 기존 타이머를 유지한다.

- 5초마다 확인하고 1분 단위 reminders, 10분 단위 automation을 중복 없는 키로 등록한다. 중단 기간의 모든 시각을 재생하지 않고 다음 주기에 현재 상태를 평가한다. 기존 마감 알림과 작업함 표시 규칙을 재사용한다. worker_alerts는 검토 대기, 배송 체험 종료 후 미발송, 설정 기준 이하 재고를 보여주는 내부 테이블이다.
- enqueue(tx, kind, key, payload, runAt)는 호출자의 트랜잭션에 참여한다. cms는 actorId·id·version·action을 담는다. publish 또는 unpublish 시점에 권한과 버전을 다시 확인한다. publish_until이 지난 항목은 공개 API에서 제외한다. 예약 등록 UI는 없다.
- 보고서 스냅샷과 pdf 작업을 함께 등록한다. 같은 보고서의 다운로드와 작업자 렌더는 PG 행을 잠그고 캐시를 다시 확인한다. 저장은 기존 비공개 report_renders의 bytea다. 직접 공개 링크 없이 조직·권한 확인, 한도와 감사를 적용한다. Chromium은 인라인 한글 폰트, 임시 프로필, 30초 제한, 프로세스당 최대 2건을 쓴다. 개별 작업자는 순차 처리한다.
- email은 accountId·template만 사용하고 작업 UUID를 outbox 고유 키로 쓴다. mock_queued는 전송 영수증이 아니다. reconcile은 향후 결제 대사용이다. 미구현 어댑터는 실패하며 실제 외부 전송 재시도 전에는 공급자 멱등성도 별도 확인한다.
- pending 중 실행 시각이 된 한 행을 FOR UPDATE SKIP LOCKED로 잠근다. 실행 중 표시는 DB 잠금이며 상태는 커밋 전까지 pending이다. 성공 시 업무 결과와 done을 함께 커밋한다. 처리 실패는 SAVEPOINT까지 되돌리고 10초, 20초 후 재시도하며 3회째 failed가 된다. 연결 종료 시 미커밋 효과와 잠금이 사라진다. 장기 작업은 DB 연결 하나를 점유하므로 풀·연결 시간 제한을 검토한다.

신뢰된 운영 셸에서 다음 쿼리로 확인한다. 개인정보가 담길 수 있는 payload는 출력하지 않는다.

```sql
SELECT id,kind,status,run_at,attempts,last_error,finished_at
FROM background_jobs WHERE status <> 'done' ORDER BY run_at LIMIT 100;
SELECT kind,count(*) FROM worker_alerts GROUP BY kind;
```

실패 원인을 해결한 뒤 승인된 관리자가 기존 실패 ID와 시도 이력을 남기고 별도의 재처리 키로만 재등록한다. 이미 처리된 외부 부수 효과는 먼저 대조한다. 큐와 PDF 보존 기간·정리 기준은 운영 전 확정한다.
