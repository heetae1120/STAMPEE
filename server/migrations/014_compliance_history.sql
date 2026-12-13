-- Preserve the combined notice shown in Phase 09-B (fccf7ed) with its three checkbox labels.
UPDATE policy_versions SET body='가상 정보로만 참여하세요. 이메일과 표시 이름은 인증과 활동 기록에 사용합니다. 마케팅은 선택 사항이며 언제든 철회할 수 있어요. 운영 정책 및 보관 기간은 검토 중입니다.' || E'\n' ||
  CASE policy WHEN 'service' THEN '[필수] 테스트 서비스 이용약관'
    WHEN 'privacy' THEN '[필수] 개인정보 수집·이용 동의' ELSE '[선택] 마케팅 소식 받기' END
  WHERE policy IN ('service','privacy','marketing') AND version='test-09b' AND created_by IS NULL;

-- A new version must be inserted for any change to a published text or a submitted application.
CREATE TRIGGER published_terms_immutable BEFORE UPDATE OR DELETE ON policy_versions
  FOR EACH ROW WHEN (OLD.status='published') EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER submitted_verification_immutable BEFORE UPDATE OR DELETE ON verification_versions
  FOR EACH ROW WHEN (OLD.submitted_by IS NOT NULL) EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER channel_rules_immutable BEFORE UPDATE OR DELETE ON channel_rules
  FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER lookup_history_immutable BEFORE UPDATE OR DELETE ON verification_lookups
  FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER approved_retention_immutable BEFORE UPDATE OR DELETE ON retention_rules
  FOR EACH ROW WHEN (OLD.approved_by IS NOT NULL) EXECUTE FUNCTION stampy_append_only();
CREATE INDEX verification_fingerprints ON verification_versions(fingerprint);
CREATE INDEX verification_files ON verification_versions USING gin(files);
CREATE INDEX private_evidence_owner ON private_evidence(organization_id,created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX private_ticket_expiry ON evidence_tickets(expires_at);
CREATE INDEX sensitive_access_resource ON sensitive_access(actor_id,target,created_at DESC);
CREATE INDEX usage_latest ON usage_events(review_id,revision,id DESC);
CREATE INDEX privacy_account ON privacy_requests(account_id,created_at DESC);
