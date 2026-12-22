-- Keep link material, recipient addresses and provider responses out of delivery history.
CREATE TABLE delivery_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 template text NOT NULL CHECK(template IN ('admin','team','verify','reset','change','payment')),
 sale_event bigint UNIQUE REFERENCES sale_events,
 state text NOT NULL CHECK(state IN ('held','queued','sending','local','accepted','failed','unknown')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((sale_event IS NOT NULL) = (template='payment'))
);
CREATE INDEX delivery_attention ON delivery_attempts(state,updated_at);
