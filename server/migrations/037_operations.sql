-- Hourly operational counters. No request bodies, URLs, identities or credentials.
-- Reuse the hour-of-day slot on subsequent days. At most 24 rows per series.
CREATE TABLE operation_failures (
  scope text NOT NULL CHECK (scope IN ('signup','recruitment','application','web','worker')),
  category text NOT NULL CHECK (category IN ('rejected','limited','paused','unavailable','internal')),
  slot smallint NOT NULL CHECK (slot BETWEEN 0 AND 23),
  hour_start timestamptz NOT NULL,
  last_seen timestamptz NOT NULL,
  attempts bigint NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (scope,category,slot)
);
