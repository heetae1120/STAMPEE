-- Signup attribution survives a later link/unlink. Never infer it from an email match.
ALTER TABLE members ADD COLUMN signup_channel text NOT NULL DEFAULT 'email'
  CHECK (signup_channel IN ('email','kakao','naver','owner_trial','unknown'));
UPDATE members m SET signup_channel=COALESCE((
  SELECT CASE WHEN i.subject LIKE 'trial:%' THEN 'owner_trial' ELSE i.provider END
    FROM social_identities i WHERE i.account_id=m.account_id
    ORDER BY linked_at,provider LIMIT 1
),'unknown') WHERE m.social_verified_at IS NOT NULL;
CREATE INDEX members_channel ON members(signup_channel,role);

-- Keep link intent bound to the initiating browser session and authentication time.
ALTER TABLE oauth_flows ADD COLUMN link_account boolean NOT NULL DEFAULT false;
ALTER TABLE login_sessions ADD COLUMN login_provider text CHECK(login_provider IN ('kakao','naver'));
ALTER TABLE operation_failures DROP CONSTRAINT operation_failures_scope_check;
ALTER TABLE operation_failures ADD CONSTRAINT operation_failures_scope_check
  CHECK (scope IN ('signup','recruitment','application','web','worker','kakao','naver','login'));
