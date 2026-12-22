-- No recipient, provider token, filenames or file bytes in recovery records.
CREATE TABLE external_intents (
 id uuid PRIMARY KEY,
 kind text NOT NULL CHECK(kind IN ('identity','evidence')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX pending_external ON external_intents(created_at);
