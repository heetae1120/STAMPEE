# 운영자 계정

## 최초 설정

실습 서버를 초기화한 뒤 같은 작업 디렉터리에서 일회성으로 실행한다. 운영·일반 개발 DB에는 실행하지 않는다.

```bash
ADMIN_INVITE_EMAIL=operator-lab@example.test npm run auth:admin
```

CLI는 로컬 auth.env를 읽는다. 서버의 별도 승인된 staging 작업은 해당 환경의 비밀 저장소에서 변수를 주입해 scripts/admin-invite.mjs를 단독 실행하는 구조다. 초기 설정은 DB 자격이 있는 작업자에게만 허용한다. 입력한 수신자의 24시간 초대만 만든다. 유효한 최초 초대나 기존 관리자가 있으면 재실행을 거부한다. 발송 실패 시 만료·취소를 먼저 검토한다.

수신자가 메일 링크에서 이름과 비밀번호를 설정하면 SUPER_ADMIN을 부여하고 초대·수락을 감사 로그에 기록한다. 일반 회원가입에서 admin을 선택할 수 없다. /admin-login에서 비밀번호 이후 [인증 앱](ADMIN_MFA_GUIDE.md)을 등록한다.

## 추가 운영자

최고 관리자는 /account에서 최근 MFA 확인 후 새 주소와 기존 admin_roles 중 하나를 선택해 초대한다. 가입한 기존 회원을 승격하지 않는다. 승인 담당자의 권한을 수락 시에도 검사한다. /admin 콘솔의 역할 관리가 보유 권한 범위, 자기 변경 및 마지막 최고 관리자 보호를 적용한다. 역할 변경은 해당 계정의 기존 세션과 대기 중 발급한 관리자 초대를 취소한다.

정지는 최고 관리자만 다른 계정 ID와 사유를 지정해 수행한다. 모든 세션과 발급 링크를 폐기한다. 권한이 전부 회수되면 다시 로그인할 수 없다. 감사 로그에서 admin.invite, admin.activate, admin.mfa, admin.role.grant, admin.role.revoke, account.suspend를 점검한다. 운영 전 복수의 독립된 최고 관리자와 복구 승인자를 지정한다.
