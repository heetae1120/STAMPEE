-- Append-only operational decisions. A proposed replacement never edits the previous record.
CREATE TABLE operating_decisions (
  topic text NOT NULL, revision int NOT NULL CHECK (revision>0),
  state text NOT NULL CHECK (state IN ('draft','returned','approved')),
  content text NOT NULL, reference text NOT NULL, reason text NOT NULL,
  author text NOT NULL REFERENCES members, actor_id text NOT NULL REFERENCES members,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(topic,revision)
);
CREATE TRIGGER operating_decisions_history BEFORE UPDATE OR DELETE ON operating_decisions
  FOR EACH ROW EXECUTE FUNCTION stampy_append_only();

-- Review sequence also protects editors from stale saves and stale approval screens.
CREATE TABLE policy_actions (
  policy text NOT NULL, version text NOT NULL, revision int NOT NULL CHECK (revision>0),
  action text NOT NULL CHECK (action IN ('draft','approve','publish')),
  actor_id text NOT NULL REFERENCES members, decisions jsonb NOT NULL DEFAULT '{}',
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(policy,version,revision),
  FOREIGN KEY(policy,version) REFERENCES policy_versions
);
CREATE TRIGGER policy_actions_history BEFORE UPDATE OR DELETE ON policy_actions
  FOR EACH ROW EXECUTE FUNCTION stampy_append_only();

-- Capture what was checked without copying a registration number or evidence payload.
CREATE TABLE verification_approvals (
  organization_id text NOT NULL, revision int NOT NULL, actor_id text NOT NULL REFERENCES members,
  certificate_id uuid NOT NULL REFERENCES private_evidence, consent_version text NOT NULL,
  status_lookup uuid REFERENCES verification_lookups, validation_lookup uuid REFERENCES verification_lookups,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(organization_id,revision),
  FOREIGN KEY(organization_id,revision) REFERENCES verification_versions
);
CREATE TRIGGER verification_approvals_history BEFORE UPDATE OR DELETE ON verification_approvals
  FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE INDEX verification_latest_lookup ON verification_lookups(organization_id,revision,operation,checked_at DESC);
