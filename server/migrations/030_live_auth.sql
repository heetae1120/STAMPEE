-- No delivery URL, plaintext contact fields or token in these records.
CREATE TABLE brand_profiles (
  organization_id text PRIMARY KEY REFERENCES organization_checks,
  sealed text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE auth_links ADD COLUMN issued_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX auth_pending_mail ON auth_links(recipient,purpose,issued_at);
