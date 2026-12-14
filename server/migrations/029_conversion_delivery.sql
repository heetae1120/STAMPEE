CREATE TABLE conversion_delivery (
 event_id uuid PRIMARY KEY REFERENCES measurement_events ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sending','accepted','failed','unknown')),
 attempts int NOT NULL DEFAULT 0,
 due_at timestamptz NOT NULL DEFAULT now()
);
