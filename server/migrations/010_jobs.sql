CREATE TABLE background_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK(kind IN ('reminders','automation','pdf','email','reconcile','cms')),
  dedupe_key text UNIQUE NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done','failed')),
  run_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  finished_at timestamptz
);
CREATE INDEX jobs_due ON background_jobs(run_at,id) WHERE status='pending';
CREATE TABLE worker_alerts (
  kind text NOT NULL, target text NOT NULL, detected_at timestamptz DEFAULT now(),
  PRIMARY KEY(kind,target)
);
CREATE TABLE email_outbox (
  dedupe_key text PRIMARY KEY, template text NOT NULL,
  account_id text NOT NULL REFERENCES accounts(id),
  state text NOT NULL DEFAULT 'mock_queued' CHECK(state='mock_queued'),
  created_at timestamptz NOT NULL DEFAULT now()
);
