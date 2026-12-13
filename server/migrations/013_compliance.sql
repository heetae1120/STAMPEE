-- Separate rights for evidence, ownership decisions, privacy processing and policy releases.
UPDATE admin_roles SET permissions=permissions || ARRAY['verification.review','evidence.read','privacy.manage','policy.manage','policy.publish','retention.manage'] WHERE id='SUPER_ADMIN';
UPDATE admin_roles SET permissions=permissions || ARRAY['verification.review','evidence.read'] WHERE id='OPERATIONS_MANAGER';
UPDATE admin_roles SET permissions=permissions || ARRAY['policy.manage'] WHERE id='CONTENT_MANAGER';

CREATE TABLE verification_cases (
  organization_id text PRIMARY KEY REFERENCES organization_checks,
  state text NOT NULL CHECK(state IN ('draft','submitted','under_review','needs_revision','verified','rejected','suspended','reverification_required','revoked')),
  version int NOT NULL, revision int NOT NULL, submitted_at timestamptz,
  decision_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
  claims text[] NOT NULL DEFAULT '{}', review_open boolean NOT NULL DEFAULT false
);
CREATE TABLE verification_claims (
  fingerprint text PRIMARY KEY, organization_id text NOT NULL REFERENCES verification_cases,
  claimed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE verification_versions (
  organization_id text REFERENCES verification_cases, revision int NOT NULL,
  payload text NOT NULL, business_type text NOT NULL, fingerprint text NOT NULL,
  files uuid[] NOT NULL, created_by text NOT NULL REFERENCES members, created_at timestamptz NOT NULL DEFAULT now(),
  consent_version text, consent_at timestamptz, submitted_by text REFERENCES members,
  PRIMARY KEY(organization_id,revision)
);
CREATE TABLE verification_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id text NOT NULL REFERENCES verification_cases,
  revision int NOT NULL, state text NOT NULL, action text NOT NULL, actor_id text NOT NULL REFERENCES members,
  message text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verification_history_org ON verification_history(organization_id,created_at);
CREATE TABLE verification_lookups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id text NOT NULL, revision int NOT NULL,
  provider text NOT NULL, operation text NOT NULL, result text NOT NULL, actor_id text REFERENCES members,
  checked_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(organization_id,revision) REFERENCES verification_versions
);
CREATE TABLE private_evidence (
  id uuid PRIMARY KEY, organization_id text NOT NULL REFERENCES organization_checks, created_by text NOT NULL REFERENCES members,
  object_key uuid UNIQUE NOT NULL, purpose text NOT NULL CHECK(purpose IN ('certificate','authority')),
  size_bytes int NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
  held boolean NOT NULL DEFAULT false
);
CREATE INDEX evidence_org ON private_evidence(organization_id,created_at);
CREATE TABLE evidence_tickets (
  digest text PRIMARY KEY, file_id uuid NOT NULL REFERENCES private_evidence,
  account_id text NOT NULL REFERENCES members, expires_at timestamptz NOT NULL
);
CREATE TABLE privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_id text NOT NULL REFERENCES members,
  kind text NOT NULL CHECK(kind IN ('access','correct','delete','export','question')),
  message text NOT NULL, response text, state text NOT NULL DEFAULT 'received' CHECK(state IN ('received','reviewing','answered','denied')),
  handled_by text REFERENCES members, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), version int NOT NULL DEFAULT 1
);
CREATE TABLE retention_rules (
  category text NOT NULL, version int NOT NULL, purpose text NOT NULL, basis text NOT NULL,
  days int CHECK(days>0), condition text NOT NULL, method text NOT NULL,
  hold boolean NOT NULL DEFAULT true, approved_by text REFERENCES members, created_by text REFERENCES members,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(category,version)
);
INSERT INTO retention_rules(category,version,purpose,basis,condition,method)
SELECT k,1,p,'법률 검토 전','보존 예외 및 미해결 사안 확인 후 수동 검토','보류' FROM (VALUES
 ('unverified','가입 확인'),('withdrawn','탈퇴 후 미해결 업무'),('evidence','사업자 검수'),('shipping','체험 배송'),
 ('support','문의 답변'),('disputes','분쟁 처리'),('campaigns','캠페인 이행'),('orders','거래 이력'),('audit','접근 책임 추적')) AS v(k,p);
CREATE TABLE retention_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category text NOT NULL, version int NOT NULL,
  actor_id text NOT NULL REFERENCES members, candidates uuid[] NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  executed_at timestamptz, FOREIGN KEY(category,version) REFERENCES retention_rules
);
CREATE TABLE sensitive_access (
  request_id uuid NOT NULL, actor_id text REFERENCES accounts, target text NOT NULL,
  purpose text NOT NULL, outcome text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sensitive_access_time ON sensitive_access(created_at);
CREATE TABLE policy_versions (
  policy text NOT NULL, version text NOT NULL, title text NOT NULL, body text NOT NULL,
  audience text NOT NULL CHECK(audience IN ('all','reviewer','business')),
  impact text NOT NULL CHECK(impact IN ('notice','reconsent','preserve','optional')),
  status text NOT NULL CHECK(status IN ('draft','approved','published')),
  effective_on date NOT NULL, previous text, reason text NOT NULL, created_by text REFERENCES members, approved_by text REFERENCES members,
  created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz, PRIMARY KEY(policy,version)
);
INSERT INTO policy_versions(policy,version,title,body,audience,impact,status,effective_on,reason,published_at)
SELECT k,'test-09b',t,b,a,i,'published','2026-12-13','개발용 초안','2026-12-13T00:00:00+09'
FROM (VALUES
 ('service','서비스 이용약관','가상 정보로만 참여하세요. 리뷰어 가입과 신청, 브랜드 가입은 무료입니다.','all','reconsent'),
 ('privacy','개인정보 처리방침','이메일과 표시 이름은 인증과 활동 기록에 사용합니다. 운영 정책 및 보관 기간은 검토 중입니다.','all','reconsent'),
 ('marketing','마케팅 수신 동의','마케팅은 선택 사항이며 언제든 철회할 수 있어요.','all','optional'),
 ('reviewer','리뷰어 활동 정책','직접 경험한 사실을 작성하고 협찬과 보상을 명시하세요.','reviewer','notice'),
 ('brand','브랜드 서비스 약관','조직 권한 검수를 받습니다. 인증만으로 유료 모집 권리가 부여되지 않습니다.','business','notice'),
 ('verification','사업자 인증 정보 처리 안내','검수와 중복 방지를 위해 가상 사업자 정보, 연락처, 증빙을 제한된 담당자에게 제공합니다. 제출을 거절하면 심사할 수 없습니다. 보존 기간은 미확정입니다.','business','notice'),
 ('sharing','제3자 제공 안내','선정된 체험의 이행에 필요한 범위로 제공을 제한합니다.','all','notice'),
 ('processing','처리위탁 안내','실제 수탁자와 이전 국가, 처리 항목을 확정하기 전입니다.','all','notice'),
 ('campaign','체험단 운영 정책','혜택·일정·신청 조건을 미리 안내하고 변경은 운영자가 검토합니다.','all','preserve'),
 ('missions','리뷰 미션 정책','긍정 평가나 높은 별점을 강요할 수 없습니다. 채널별 표시 기준을 확인하세요.','all','preserve'),
 ('rewards','스탬프 및 리워드 정책','승인된 활동의 보상만 원장에 기록합니다. 현금 출금은 제공하지 않습니다.','all','preserve'),
 ('refund','취소 및 환불 정책','요청별 사실관계를 검토합니다. 금액과 지급 조건은 미확정입니다.','all','preserve'),
 ('copyright','콘텐츠 저작권 및 이용','별도 이용 동의 없이 콘텐츠를 광고에 재사용할 수 없습니다.','all','preserve'),
 ('support','분쟁 및 고객지원','문의 및 분쟁은 담당자가 자료를 확인한 후 답변합니다.','all','notice')
) AS v(k,t,b,a,i);
INSERT INTO policy_versions(policy,version,title,body,audience,impact,status,effective_on,reason,published_at)
SELECT k,'test-09c',t,'사실관계와 참여자 영향을 확인해 운영자가 검토합니다. 자동 환불과 제재는 적용하지 않습니다.',
 'all','preserve','published','2026-12-13','개발용 초안','2026-12-13T00:00:00+09'
FROM (VALUES ('shortfall','모집 미달'),('selection_cancel','선정 취소'),('no_show','노쇼'),('reschedule','일정 변경'),
 ('missing_review','리뷰 미제출'),('revision','리뷰 보완'),('benefit','혜택 불일치'),('business_fault','사업자 귀책'),
 ('reviewer_fault','리뷰어 귀책'),('platform_fault','플랫폼 오류'),('dispute','분쟁'),('reward_cancel','리워드 취소')) AS v(k,t);
CREATE TABLE channel_rules (
  channel text NOT NULL, version int NOT NULL, enabled boolean NOT NULL, mission_type text NOT NULL,
  guidance text NOT NULL, created_by text REFERENCES members, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(channel,version)
);
INSERT INTO channel_rules(channel,version,enabled,mission_type,guidance) VALUES
 ('blog',1,true,'experience','본문 시작 부분에 받은 상품·서비스와 추가 보상을 분명하게 표시하세요.'),
 ('instagram',1,true,'experience','첫 화면에서 협찬과 보상이 보이도록 하고 플랫폼의 파트너십 표시 기능을 확인하세요.'),
 ('youtube',1,true,'experience','영상과 설명에 제공 내역을 안내하고 유료 프로모션 설정을 확인하세요.'),
 ('shortform',1,true,'experience','짧은 영상 안에서도 제공 조건과 경제적 이해관계를 쉽게 볼 수 있게 표시하세요.');
CREATE TABLE campaign_terms (
  campaign_id uuid REFERENCES campaigns, campaign_version int NOT NULL, documents jsonb NOT NULL,
  channels jsonb NOT NULL, checks text[] NOT NULL, actor_id text REFERENCES accounts,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(campaign_id,campaign_version)
);
CREATE TABLE usage_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, review_id uuid NOT NULL REFERENCES reviews,
  revision int NOT NULL, author_id text REFERENCES members, campaign_id uuid REFERENCES campaigns,
  allowed boolean NOT NULL, purpose text, channel text, expires_at timestamptz, conditions text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER verification_history_immutable BEFORE UPDATE OR DELETE ON verification_history FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER sensitive_access_immutable BEFORE UPDATE OR DELETE ON sensitive_access FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER usage_events_immutable BEFORE UPDATE OR DELETE ON usage_events FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER campaign_terms_immutable BEFORE UPDATE OR DELETE ON campaign_terms FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
