-- Transport receipt and destination-server outcome are separate facts.
ALTER TABLE delivery_attempts ADD COLUMN provider_ref text UNIQUE;
CREATE TABLE auth_mail_results (
  event_digest text PRIMARY KEY,
  delivery_id uuid NOT NULL REFERENCES delivery_attempts,
  outcome text NOT NULL CHECK(outcome IN ('delivered','bounced','failed','delivery_delayed','complained')),
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(delivery_id,outcome)
);
CREATE TRIGGER mail_result_immutable BEFORE UPDATE OR DELETE ON auth_mail_results
  FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
