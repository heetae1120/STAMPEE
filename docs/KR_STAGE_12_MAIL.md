# STAMPEE 인증 메일 발신 확인

키츠노드는 회원 인증 메일에 `auth@stampee.co.kr`을 사용한다. 답장 주소는 서버의 `SUPPORT_EMAIL` 값을 Resend의 `reply_to`에 넣는다. 문의 메일함은 별도로 관리한다. 안내 서버에는 회원 DB나 메일 키를 넣지 않는다.

## 가비아 설정

[Resend 도메인](https://resend.com/domains)에서 `stampee.co.kr`과 도쿄 리전 `ap-northeast-1`을 선택한다. 반환 경로는 `send`를 사용한다. 발신은 켜고 수신, 클릭 추적, 열람 추적은 끈다. [가비아 DNS 관리툴](https://dns.gabia.com/)에서 다음 값을 대조한다.

| 종류 | 유형 | 호스트 | 값 |
|---|---|---|---|
| DKIM | TXT | resend._domainkey | Resend의 이 도메인에 발급된 Content 전체 |
| SPF | CNAME | send | send.forge.rmta.net. |
| SPF | CNAME | rsend | rsend-apne1.forge.rmta.net. |
| DMARC 권장 | TXT | _dmarc | `v=DMARC1; p=none;` |

가비아 CNAME 값은 마지막 마침표까지 입력한다. 기존 DMARC 정책을 덮어쓰거나 중복 등록하지 않는다. 기본 주소와 www의 웹 연결, 현재 수신용 MX를 보존한다. 위 Forge 구성에서는 두 CNAME이 SPF와 반송 경로를 제공한다. 같은 호스트에 TXT나 MX를 추가하지 않는다.

## 공개 DNS 대조

이 검사는 선택 사항이다. 저장소 루트의 Git 제외 폴더에 `.stampy-local/resend-records.json`을 만든다. 다음 예시에서 꺾쇠괄호 부분을 포함한 DKIM 값 전체를 Resend가 표시한 실제 TXT 값으로 바꾼다. API 키나 메일 본문은 넣지 않는다.

```json
{
  "name": "stampee.co.kr",
  "records": [
    {"record":"DKIM","name":"resend._domainkey","type":"TXT","value":"<DKIM 원문 전체>"},
    {"record":"SPF","name":"send","type":"CNAME","value":"send.forge.rmta.net."},
    {"record":"SPF","name":"rsend","type":"CNAME","value":"rsend-apne1.forge.rmta.net."}
  ]
}
```

Node.js 24에서 `npm run check:mail-dns`를 실행한다. 이 명령은 DNS만 조회하며 발송이나 설정 변경을 수행하지 않는다. DMARC와 수신 MX는 판정에서 제외한다.

- 종료 코드 0 · `DNS_MATCH_ONLY`는 발신 레코드 3개가 일치한다는 의미다.
- 종료 코드 1 · `CHECK_REQUIRED`일 때 `MISSING`은 DNS 응답에 레코드가 없고, `MISMATCH`는 값이 다르거나 중복됐고, `DNS_ERROR`는 조회에 실패했다는 의미다.
- 종료 코드 2 · 입력 파일이나 기준 레코드를 확인한다. 두 CNAME 중 하나만 있어도 검사를 중단한다.

## 수신 확인 순서

1. Resend가 도메인과 발신용 세 행에 각각 Verified, Forge에 Ready를 표시하는지 확인한다.
2. 승인된 수신처에만 시험 메일 한 통을 발송한다. Resend 접수와 수신 서버의 전달 결과를 구분한다. 응답이 불명확하면 재발송 전에 이력을 확인한다.
3. 실제 메일함에서 발신 주소와 답장 대상을 대조하고 시험 링크를 직접 확인한다. 인증 링크, 수신처, 키와 웹훅 비밀값은 로그와 Git에 남기지 않는다.
4. 회원가입과 운영 발송은 [공개 전 점검](KR_STAGE_12.md)에 따라 별도로 승인한다. 로컬 `tests/kr12-email-intake.test.mjs`는 모의 발송과 두 회원 유형의 계정 인증 절차를 검사한다.

[Resend 등록 안내](https://resend.com/docs/add-a-domain) · [가비아 DNS 입력 방법](https://customer.gabia.com/manual/31/287/1201)
