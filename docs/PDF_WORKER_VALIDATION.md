# PDF 작업자 검증

**P1-01 BLOCKED** · 호스트 렌더링과 컨테이너 렌더링의 결과가 다르다. 이전 10-worker와 이번 Dockerfile의 worker 타깃에서 모두 Chromium 시작을 차단하는 권한 오류가 재현됐다. web 및 worker 이미지는 로컬에서 빌드했다.

## 재현

```bash
docker build --target web -t stampy:11-web .
docker build --target worker -t stampy:11-worker .
docker run --rm --network none --pull=never stampy:11-worker node scripts/pdf-check.mjs
```

- 실제 비특권 사용자 node(uid 1000), Debian 12 Chromium 156.0.8078.149. 최초 PDF가 `PDF_UNAVAILABLE`로 종료했다. 같은 격리 환경의 빈 문서 기동에서도 `Failed to move to new namespace`, `errno = Operation not permitted`, zygote 종료 코드 1이 나왔다. 폰트나 보고서 원문을 해석하기 전의 실패다. 어느 호스트 보안 정책이 거부하는지는 확정하지 않았다.
- 비특권 권한과 Chromium 샌드박스를 유지했다. 브라우저 격리 해제와 특권 컨테이너는 사용하지 않았다. `server/reports/pdf.mjs`는 렌더마다 임시 프로필 생성, Pretendard 로딩, A4 출력과 정리를 수행한다. 프로세스당 동시 2개, 제한 시간 30초다.
- 호스트에서 `npm run test:release-pdf`와 동일한 시험을 통합 실행했다. 외부 이미지 없이 55행 표·SVG 막대·긴 URL을 넣어 두 건 동시 생성, 각각 8쪽 119,956바이트였다. pdftotext로 한글 제목·끝 행·끝 문구·URL을 확인했다. 시각적 인쇄 전수 검사는 미실행이다.
- 실제 로컬 API에서 최종 보고서 생성과 PDF·CSV 다운로드, 기준 집계, 조직 제한과 큐 처리를 검증했다. DB 오류 후 재처리와 작업자 교체는 공통 큐 시험이다. 배포 대상 컨테이너에서 PDF 처리 중 강제 종료와 재시작 복구는 미검증이다.

## 해제 조건

호스팅 후보의 비특권 사용자 namespace와 브라우저 격리 지원을 먼저 확인한다. 미지원이면 격리를 지원하는 전용 작업자 호스트를 평가한다. 동일 이미지를 후보 환경에서 기동해 PDF 검사, 동시 처리, 장문·한글·도표 육안 확인, 조직별 다운로드, 실패와 재시작 후 단일 완료 및 임시 파일 정리를 다시 입증한다. 결과와 실행 정책을 보안·운영 책임자가 승인하기 전 PDF 제공은 보류한다. CSV만 제공하는 임시 정책은 별도 사용자 승인 대상이다.
