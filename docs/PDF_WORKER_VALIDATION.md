# PDF 작업자 검증 · Phase 13

## Phase 13 · 렌더링과 저장 분리

- 027_render_lease.sql과 server/reports/lease.mjs에 전용 경로를 추가했다. SKIP LOCKED로 150초 예약, 커밋, 불변 스냅샷 읽기, DB 연결 반환, 최대 120초 렌더, 짧은 저장 트랜잭션 순서다. 작업 UUID와 예약 토큰, 기한, 원 작성자와 스냅샷, 기존 ready 여부를 재확인한다. 처리 중 죽으면 기한이 지난 작업을 다시 예약할 수 있다. 세 번 실패 시 수동 확인 대상으로 남긴다.
- tests/render-lease.test.mjs는 연결 1개의 풀에서 렌더링을 1초 이상 멈추고 보고서·작업 행 NOWAIT와 실제 관리자 상태 API를 호출했다. 최초 측정 합계 11ms. 렌더링 중 동일 작업 재선점 거절, 기한을 앞당긴 뒤 다른 작업자의 저장 1건·알림 1건, 기존 결과의 superseded를 확인했다.
- worker-paged 이미지를 비특권·읽기 전용·권한 제거·네트워크 없음으로 실행했다. 한글 11쪽씩 2건 동시 출력, Pretendard·이미지·쪽 번호·긴 URL과 PDF 본문을 검사했다. DB 연동 시에는 실습 DB의 네트워크를 공유한다. Python 자식은 허용한 환경만 받고 data 프로토콜만 읽는다. 작업자 종료 후 재시도와 권한 있는 PDF·CSV 다운로드도 확인했다.
- 개발용 즉시 다운로드의 이전 경로는 잠금을 사용할 수 있다. 호스팅은 미완성 PDF에 PDF_PENDING을 반환한다. 최종 호스트의 대량 처리, 네트워크 격리 정책과 메모리 한도는 미검증이다. 아래 11.5의 긴 잠금 설명은 이전 구현 기록이다.

## 결론

비특권 Docker에서 브라우저를 쓰지 않는 `worker-paged`로 저장 보고서를 생성하고 권한이 있는 사업자로 내려받았다. 로컬 PDF 제공 경로는 검증했다. 기존 Chromium worker의 namespace 제약은 남아 있다. 최종 호스팅에서 재검증하기 전 P1-01을 운영 기준으로 닫지 않는다.

## 재현과 조치

- Phase 11 web과 worker를 각각 빌드했다. `docker run --rm --network none --pull=never stampy:11-worker node scripts/pdf-check.mjs`는 PDF_UNAVAILABLE로 종료했다. Debian 12, UID 1000, Chromium 156.0.8078.149, 임시 프로필 쓰기 가능. 빈 페이지에서도 namespace 생성이 EPERM이고 `unshare -Ur`도 실패했다.
- user namespace 상한은 2147483647, unprivileged_userns_clone 파일은 없었다. seccomp mode 2, 필터 2개와 컨테이너 커널 제한을 확인했다. 개별 필터와 AppArmor 중 정확한 거부 주체는 특정하지 못했다. [Chromium Linux 격리](https://github.com/chromium/chromium/blob/main/sandbox/linux/README.md)와 [Playwright 컨테이너 안내](https://github.com/microsoft/playwright/blob/main/docs/src/docker.md)를 참조했다. 샌드박스와 호스트 보안 정책은 그대로 유지했다.
- 대체 워커는 WeasyPrint 70.0을 별도 가상환경에서 실행한다. 서버가 이스케이프한 저장 HTML과 글꼴만 자식 프로세스에 전달한다. 파일·원격 URL 조회를 차단하고 data URI만 허용한다. 비밀 환경 변수는 상속하지 않는다. 웹과 기본 worker에는 이 Python 환경이 없다.
- 첫 실제 양식은 30초 제한에서 실패했다. 별도 렌더링은 컨테이너 실행 포함 약 71초에 3쪽을 생성했다. 글꼴 굵기를 줄이고 대체 엔진만 최대 120초로 제한했다. 출력 상한 32 MiB, 프로세스당 슬롯 2개, 임시 디렉터리를 개별 정리한다. 장기 작업 중 DB 연결 한 개와 행 잠금을 점유하므로 호스트 CPU·메모리·풀과 유휴 트랜잭션 한도를 함께 시험한다.
- hosted 다운로드는 캐시가 없으면 대기 409 또는 최종 실패 503을 반환한다. 웹에서 브라우저를 실행하지 않는다. 워커가 저장본을 잠그고 중복 렌더를 막는다. 테스트·개발의 기존 Chromium 경로도 유지했다.

## 재현 명령과 결과

```bash
docker build --target worker-paged -t stampy:115-paged .
docker run --init --rm --pull=never --network none --cap-drop ALL \
  --security-opt no-new-privileges --read-only --tmpfs /tmp:rw,nosuid,nodev,noexec,size=160m \
  stampy:115-paged node scripts/pdf-check.mjs
node --env-file=.stampy-local/auth.env --test tests/rc-pdf.test.mjs
```

이 환경의 빌드에서는 BuildKit의 `--secret id=proxy_ca,src=/etc/ssl/certs/ca-certificates.crt`로 신뢰 저장소를 일시 마운트했다. 실험에는 Docker Compose의 stampy-auth-identity-db-1과 Poppler도 필요하다.

|시험|확인 내용|
|---|---|
|동시 생성|네트워크 차단 상태에서 11쪽 두 건. 각각 약 25 KB. 글꼴 포함, 한글 추출, 마지막 행·URL·쪽 번호와 32×16 PNG 객체 확인. 표·SVG·줄바꿈을 첫쪽과 끝쪽에서 이미지로 검수|
|작업자 복구|격리된 테스트 DB 네트워크를 공유한 컨테이너를 작업 중 종료. 미커밋 쓰기 롤백 확인. 다음 작업은 의도적으로 실패시키고 실행 시각만 앞당겨 재시도. 두 실행 중 완료 1개, ready 캐시 1개|
|파일 제공|실제 사업자 API 경유 PDF와 CSV 다운로드 기록 2개. 저장 제목·승인 수치와 대조. 3쪽 PDF 첫쪽을 이미지로 확인. 타 조직·조작된 URL은 기존 Phase 07 권한 시험과 함께 검토|
|한계|검증 대상은 서버 템플릿이다. 임의 HTML·외부 이미지·모든 표 조합·운영 동시 부하는 보장하지 않는다. 도구 출력 파일은 저장소에 보관하지 않는다|

## 호스팅 선택표

|구성|격리·실행|연결·복구|비용·지역·부담|
|---|---|---|---|
|Render Web Service + Background Worker|컨테이너 USER node와 장기 Node 프로세스, paged 우선. Chromium sandbox와 namespace 지원 미확인|같은 지역 PostgreSQL TLS, 재시작 정책과 heartbeat 확인, 작은 인스턴스에서 1·2건 메모리 측정|웹·워커 별도 과금 가능. 관리 부담 낮지만 리전·제한·복구 시간 실측 필요|
|웹 한 곳 + 별도 Linux VM|별도 비특권 계정·커널에서 격리 시험 가능. 상시 실행과 CPU 한도 관리|TLS 연결, 방화벽, systemd 재시작, 큐 재처리와 예비 이미지|웹과 VM·전송·백업 비용. 양쪽 리전·국외 이전 및 패치 책임 확인|
|Linux VM 한 대에서 분리|별도 사용자·서비스와 CPU·메모리 제한. Chromium은 실제 sandbox 동작 확인 후만 허용|DB TLS, 개별 자동 재시작. 호스트 장애 시 웹과 워커가 함께 멈춰 대체 호스트 훈련 필요|단일 컴퓨트 비용, 보안·백업·업데이트 및 지역 선정은 운영자 책임|

Render 공식 자료는 접근 제한으로 세부 지원을 확인하지 못했다. 다른 제공자도 공식 격리 지원 확인 없이 추천하지 않는다. **한 구성만** 선택한다. 선정 후 같은 이미지로 장문·동시 생성, OOM·종료·재시작, 알림, 폰트·차트, 파일 권한과 다운로드까지 다시 수행한다. 실패 시 공개 판매를 보류하고 CSV와 기존 캐시만 제공한다.
