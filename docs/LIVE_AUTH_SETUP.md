# STAMPY 회원 서버 연결 안내

**현재 외부 연결은 BLOCKED다.** 이 작업 환경에서 STAMPY 전용 관리형 계정, 프로젝트, 도메인, 서버 Secret을 확인할 수 없었다. 계정을 이미 보유했다면 중복 가입하지 않는다. GitHub Pages는 기존 정적 데모다. 가입과 로그인은 별도 HTTPS 주소의 Node 24 서버에서만 처리한다.

## 대표자가 준비할 일

|서비스와 설정 위치|용도와 가능한 시작 비용|대표자가 할 일|설정 이후 개발자가 확인할 일|
|---|---|---|---|
|[Supabase](https://supabase.com/dashboard) · [인증 제공자](https://supabase.com/dashboard/project/_/auth/providers)|영구 PostgreSQL과 이메일 인증. 무료 프로젝트 잔여분으로 검증 가능|로그인 후 STAMPY 전용 조직·검증 프로젝트와 리전을 정한다. 다른 서비스 DB를 공유하지 않는다|직접 가입과 자동 인증 차단, 사설 스키마, 최소 권한, TLS, 세션과 복원을 검사한다|
|[Resend](https://resend.com/domains) · [키](https://resend.com/api-keys) · [웹훅](https://resend.com/webhooks)|인증 메일 전용. 무료 한도 내 시험 후보. 보유 도메인이 없으면 비용이 생길 수 있다|소유 도메인과 DNS 수정 권한을 확인하고 지정 레코드를 등록한다. 시험 수신 주소와 별도 관리자 주소를 지정한다|승인 주소에 한해서 도착, 링크, 중복, 지연, 반송과 서명 검증을 확인한다|
|[Render](https://dashboard.render.com/)|GitHub Pages와 분리된 Docker 웹 서비스, HTTPS. 검증용 무료 웹 플랜 제공 여부 확인 필요|저장소 연결 가능 여부를 확인한다. **생성이나 첫 동기화도 배포가 될 수 있어 승인 전 실행하지 않는다**|승인 이후 고정할 커밋, 웹 서비스 URL과 인증서, DB 연결, 재시작, 접근 로그를 확인한다|

비밀번호·키를 채팅이나 저장소에 붙이지 않는다. 환경별 Secret 관리 화면에 직접 등록하고 등록 여부만 공유한다. 이메일 수신 시험, DNS 변경, 운영자 초대, 배포와 공개 모집은 목적별로 승인한다. 유료 전환, 카드 등록, 도메인 구매도 따로 승인한다. 스테이징 주소를 확보하더라도 실사용자에게 안내하지 않는다.

## 공식 자료와 무료 사용 조건

- [Supabase 요금 문서 원본](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/platform/billing-on-supabase.mdx)은 소유자·관리자로 참여하는 조직 전체에서 활성 무료 프로젝트 2개, 프로젝트당 DB 500MB, 무료 구간 월간 활성 사용자 50,000명을 명시한다. 중지 가능성과 조직 단위 할당을 확인한다. [공식 약관 원문 v5](https://github.com/supabase/supabase/blob/master/apps/www/data/legal/terms/v5.mdx) 2조에는 허가 사용자, 내부 사업 목적, 주문 범위와 재판매·재제공 제한이 있다. STAMPY가 자체 서비스를 제공하는 범위와 적용 계약·DPA를 확인한다. 무료 계정만으로 공개 상용 운영 조건이 모두 충족됐다고 판단하지 않는다.
- [Supabase 가입 설정](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/general-configuration.mdx), [키 규칙](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/getting-started/api-keys.mdx), [Data API](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/api/securing-your-api.mdx)를 확인했다. 새 불투명 키는 `apikey`로 전송하고 JWT와 구별한다. 서버 키는 강한 권한을 가져 클라이언트에서 사용하지 않는다.
- [Resend 공식 발송 방식](https://github.com/resend/resend-skills/blob/main/skills/resend/references/sending/overview.md), [중복 방지](https://github.com/resend/resend-skills/blob/main/skills/resend/references/sending/best-practices.md), [사용량](https://github.com/resend/resend-skills/blob/main/skills/resend/references/usage.md), [수신 이벤트](https://github.com/resend/resend-skills/blob/main/skills/resend/references/webhooks.md)와 [공식 SDK](https://github.com/resend/resend-node/blob/main/src/emails/emails.ts)를 대조했다. 일·월 한도는 송수신 합계이며 도메인 수 제한도 확인한다. [요금](https://resend.com/pricing)과 [약관](https://resend.com/legal/terms-of-service)에서 현재 계정의 상업 이용, 거래 메일 및 발송 제한을 확인하기 전까지 실사용은 보류한다.
- [Render 공식 컴퓨팅 안내](https://github.com/render-oss/skills/blob/main/skills/render-deploy/references/compute-plans.md), [배포 정의](https://github.com/render-oss/skills/blob/main/skills/render-deploy/references/blueprints.md)를 확인했다. [무료 웹 서비스](https://render.com/docs/free)의 유휴 중지·재기동, 공유 실행 시간, 임시 디스크, 전송량과 [상업 이용 약관](https://render.com/terms)을 확인한다. 영속 DB나 메일함을 웹 컨테이너 내부 파일에 두지 않는다. 무료 웹 인스턴스로 상시 작업자나 운영 가용성을 보장할 수 없다.
- 이 클라우드에서는 공식 사이트와 약관·가격표 직접 요청이 프록시 403으로 차단됐다. 허용된 공식 GitHub 원본을 확인한 범위다. Resend·Render의 최신 무료 한도 수치, 상업 사용 계약, 계정별 신용카드 필요 여부와 Render 원격 스키마 검증은 **미확인**이다. 서비스를 구매하거나 시험 주소로 발송하지 않았다.

## 환경별 구분

|구분|접속과 저장|인증·메일|
|---|---|---|
|Local|`127.0.0.1:3400`, 별도 PostgreSQL 17 실습 컨테이너, Node 재시작 시 유지, DB 컨테이너 종료 시 소실|GoTrue, 로컬 파일 수신함만. `npm run auth:preview -- --owner`|
|Staging|전용 HTTPS 서비스와 검증용 Supabase 프로젝트, `stampy` 스키마|승인한 시험 수신자만. 공개 가입은 최초 비활성|
|Production|다른 서비스·프로젝트·DB 계정·세션키·암호화키·발송키·웹훅키·발신 도메인|검증, 실무 약관, 별도 운영 배포와 공개 가입 승인을 다시 거친다|

## 운영자가 준비할 서버 설정

[스테이징 예시](../.env.staging.example)와 [운영 예시](../.env.production.example)는 이름과 비활성 기본값만 갖는다.

|변수|값의 출처와 검증|
|---|---|
|`APP_ENV`, `APP_BASE_URL`, `PORT`|`staging` 또는 `production`. HTTPS origin만, 끝 슬래시·경로 제외. 동일 출처에서 정적 자원과 `/api/v1` 제공|
|`DATABASE_URL`, `DATABASE_SCHEMA`, `DATABASE_SSL_MODE`, `DATABASE_POOL_SIZE`|런타임 전용 DSN, `stampy`, `verify-full`, 작은 풀부터 시작. 쿼리 옵션과 프래그먼트 제외. 필요하면 제공자의 CA를 `NODE_EXTRA_CA_CERTS` 파일로 주입|
|`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVER_SECRET_KEY`|동일 프로젝트의 HTTPS 주소와 API 키. 서버가 `/auth/v1`을 붙인다. 공개 가능 키도 이 구현에서는 서버에만 보관|
|`SESSION_SECRET`, `ENCRYPTION_KEY`|환경별로 독립 난수 32바이트를 각각 64자리 hex로 저장한다. 이전 암호화키로 봉인한 데이터를 이관하기 전에 키를 폐기하지 않는다|
|`RESEND_API_KEY`, `EMAIL_FROM`, `RESEND_WEBHOOK_SECRET`|발송 도메인 한정 sending-only 키, 인증된 발신자, 해당 환경 수신 이벤트의 Svix 서명키|
|`AUTH_TEST_RECIPIENTS`|명시적으로 승인한 주소만 쉼표로 구분. 관리자 최초 초대 대상도 포함. 빈 값이면 제한 발송 불가|
|`AUTH_PROVIDER`, `EMAIL_PROVIDER`, `AUTH_SEND_ENABLED`|초기 disabled, disabled, false. 인증·메일 심사 후에만 supabase, resend, true|
|`PUBLIC_SIGNUP_ENABLED`|처음 false. 별도 가입 검토와 게시 약관 통과 이후에만 해당 환경에서 true|
|`PAYMENT_ENABLED`, `PAYMENT_MODE`, `PAYMENT_PROVIDER`|false, OFF, disabled 유지. 거래 알림, 광고, 소셜, 인덱싱도 계속 비활성|

### DB 적용 순서

1. 운영과 분리된 새 프로젝트에만 적용한다. 사용자 확인과 백업 없이 기존 스키마에 이관하지 않는다. Supabase Data API가 필요 없으므로 끄고 노출 스키마에서 `stampy`를 제외한다. 계정 관리자와 웹 프로세스는 다른 DB 사용자로 둔다.
2. 이관 소유자가 전용 스키마와 제한 역할을 준비한다. 아래 SQL은 신규 프로젝트 예시다. 기존 동명 역할이나 스키마가 있으면 성격을 확인하고 진행한다. 역할 암호는 보호된 콘솔이나 psql의 비공개 입력으로 따로 설정한다.

```sql
CREATE SCHEMA stampy;
REVOKE ALL ON SCHEMA stampy FROM PUBLIC;
CREATE ROLE stampy_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
```

3. 이관 작업에서만 소유자 DSN과 `APPROVE_MIGRATION`에 승인 대상 환경명을 주입하고 `npm run db:migrate`를 실행한다. 이관 001~031과 환경 바인딩을 확인한다. 이관 소유자로 [권한 SQL](../scripts/identity-grants.sql)을 실행한다. 새 이관 뒤에 반복한다. 인증·공개 스키마와 기존 사용자 자료는 건드리지 않는다.
4. 런타임은 `stampy_runtime`으로만 연결한다. 스키마 생성, DDL, 역할 변경, 인증·익명 Data API 접근과 회원 삭제 권한을 허용하지 않는다. RLS는 전용 서버 역할만 통과시키며 회원·조직별 범위는 서버의 세션·업무 검사로 강제한다. 관리형 Supabase에서 다른 프로젝트나 일반 API 토큰으로 읽히지 않는지 실측한다.
5. Supabase에서 직접 가입과 익명 로그인을 끄고 이메일 방식과 이메일 확인을 켠다. 소셜을 끄고 Site URL 및 허용 리디렉션을 해당 HTTPS 주소로 제한한다. 인증 서버가 시작할 때와 사용자 생성 전에 `/settings`를 검사한다. 관리형 버전에서 잘못된 비밀번호와 인증 대기 응답, 발급자·대상·사용자 대조를 다시 확인한다.

### 호스팅과 발송

[Render 검토용 파일](../deploy/render-staging.example.yaml)은 자동 배포 중지, 단일 웹 프로세스, 인증과 결제 비활성으로 작성했다. YAML 구문만 로컬 확인했다. 첫 생성도 배포에 해당한다. 공급자가 무료 설정을 거절하면 유료로 대체하지 않는다. 운영은 다른 서비스에서 승인한 커밋과 환경을 사용한다. 기존 Dockerfile 최종 대상은 `web`이다. 상태 확인은 `/api/v1/health`다. 경계에서 HTTPS로 강제 전환하고 직접 원본 접근을 막는다. 프록시 주소 공유에 따른 요청 제한을 실측한다. 클라이언트가 보낸 IP 헤더를 그대로 신뢰하지 않는다.

Resend에서 SPF·DKIM 검증과 DMARC 방침을 확인하고 인증 링크의 클릭·열람 추적은 끈다. 전용 웹훅 경로 `/api/v1/mail/resend`에서 delivered, bounced, delivery_delayed, failed, complained 이벤트만 구독한다. HTTPS 접근은 동일 서비스에서 처리한다. 요청 본문과 연결 주소·서명은 기록하지 않는다. 수신 서버 도달과 사용자 메일함 열람은 다르다. 반송·신고는 운영자가 확인한다. 자동 재발송은 하지 않는다.

`npm run diagnose`는 외부 검증을 대신하지 않는다. 승인된 환경의 보호된 단발 작업에만 `AUTH_CHECK_TARGET`에 대상 환경명을 주입해 `npm run auth:check`를 실행한다. 이관·DB 권한, 직접 가입 차단, 가입 정책과 중지 상태를 읽는다. 발송 또는 가입은 하지 않는다. 복구 검토는 별도 작업자 `npm run worker -- --once`로 확인한다. 상시 작업자 비용과 운영 환경 기동은 별도 결정한다.
