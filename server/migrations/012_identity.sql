-- Legacy accounts have no member record and cannot sign in.
CREATE TABLE members (
  account_id text PRIMARY KEY REFERENCES accounts,
  role text NOT NULL, email text UNIQUE NOT NULL CHECK(email=lower(email)),
  status text NOT NULL DEFAULT 'EMAIL_UNVERIFIED'
    CHECK(status IN ('EMAIL_UNVERIFIED','ACTIVE','RESTRICTED','SUSPENDED','WITHDRAWAL_PENDING','WITHDRAWN')),
  verified_at timestamptz, onboarded_at timestamptz, last_login timestamptz,
  notifications boolean NOT NULL DEFAULT true, withdrawn_at timestamptz, withdrawal_review jsonb,
  factor text, enrolled_at timestamptz, last_step bigint,
  FOREIGN KEY (account_id,role) REFERENCES account_roles
);
CREATE TABLE social_identities (
  provider text CHECK(provider IN ('kakao','naver')), subject text NOT NULL,
  account_id text NOT NULL REFERENCES members, linked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(provider,subject), UNIQUE(account_id,provider)
);
CREATE TABLE consent_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, account_id text NOT NULL REFERENCES members,
  policy text NOT NULL, version text NOT NULL, effective_on date NOT NULL,
  accepted boolean NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consent_history ON consent_events(account_id,policy,id DESC);
CREATE TRIGGER consent_append_only BEFORE UPDATE OR DELETE ON consent_events
  FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE TABLE organization_checks (
  organization_id text PRIMARY KEY REFERENCES organizations,
  owner_id text NOT NULL REFERENCES members,
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','verified','restricted')),
  FOREIGN KEY(owner_id,organization_id) REFERENCES memberships
);
CREATE TABLE login_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), digest text UNIQUE NOT NULL,
  account_id text NOT NULL REFERENCES members, organization_id text,
  created_at timestamptz NOT NULL DEFAULT now(), touched_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL, mfa_at timestamptz,
  FOREIGN KEY(account_id,organization_id) REFERENCES memberships ON DELETE CASCADE
);
CREATE INDEX login_owner ON login_sessions(account_id);
CREATE TABLE auth_links (
  digest text PRIMARY KEY, purpose text NOT NULL, recipient text NOT NULL,
  account_id text REFERENCES members, extra jsonb NOT NULL DEFAULT '{}', expires_at timestamptz NOT NULL
);
CREATE INDEX link_owner ON auth_links(account_id,purpose);
CREATE TABLE auth_limits (
  digest text PRIMARY KEY, until_at timestamptz NOT NULL, attempts int NOT NULL
);
CREATE TABLE oauth_flows (
  digest text PRIMARY KEY, browser text NOT NULL, provider text NOT NULL, session_id uuid REFERENCES login_sessions ON DELETE CASCADE,
  verifier text, subject text, expires_at timestamptz NOT NULL
);
CREATE TABLE identity_runtime (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton));

