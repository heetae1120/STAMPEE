INSERT INTO platform_settings(key,value)
SELECT 'pause.'||key,'false'::jsonb FROM unnest(ARRAY['signup','recruitment','orders','payment','tracking','maintenance']) AS k(key);
INSERT INTO platform_setting_versions(key,version,value,reason)
 SELECT key,version,value,'초기값' FROM platform_settings WHERE key LIKE 'pause.%';

CREATE TABLE measurement_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), digest text NOT NULL UNIQUE,
 member_id text UNIQUE REFERENCES members, analytics boolean NOT NULL, ads boolean NOT NULL,
 policy text NOT NULL, first_touch jsonb NOT NULL, last_touch jsonb NOT NULL,
 granted_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours'
);
CREATE TABLE measurement_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES measurement_sessions ON DELETE CASCADE,
 version int NOT NULL DEFAULT 1, name text NOT NULL, actor_type text NOT NULL, origin text NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(), attribution jsonb NOT NULL, consent jsonb NOT NULL,
 campaign_id uuid, product text, order_id uuid, amount int, dedupe text NOT NULL, mode text NOT NULL,
 outcome text NOT NULL DEFAULT 'internal_only', UNIQUE(session_id,name,dedupe)
);
CREATE UNIQUE INDEX measurement_one_purchase ON measurement_events(order_id) WHERE name='purchase';
CREATE INDEX measurement_report ON measurement_events(mode,name,occurred_at);
CREATE TABLE worker_pulse (worker text PRIMARY KEY, seen_at timestamptz NOT NULL);
