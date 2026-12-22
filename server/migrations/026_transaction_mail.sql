CREATE TABLE transaction_mail (
 notification_id uuid PRIMARY KEY REFERENCES notifications,
 environment text NOT NULL CHECK(environment IN ('test','staging','production')),
 template text NOT NULL,
 state text NOT NULL CHECK(state IN ('held','queued','sending','accepted','delivered','failed','unknown','bounced','suppressed','cancelled')),
 attempts int NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 due_at timestamptz NOT NULL DEFAULT now(),
 changed_at timestamptz NOT NULL DEFAULT now(),
 provider_id text UNIQUE,
 claimed_at timestamptz
);
CREATE INDEX mail_due ON transaction_mail(due_at,notification_id) WHERE state='queued';
CREATE INDEX mail_rate ON transaction_mail(claimed_at);
CREATE TABLE mail_suppression (
 account_id text PRIMARY KEY REFERENCES members,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION cancel_changed_recipient() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE transaction_mail m SET state='cancelled',changed_at=now()
  FROM notifications n WHERE m.notification_id=n.id AND n.account_id=NEW.account_id AND m.state='queued';
  RETURN NEW;
END $$;
CREATE TRIGGER cancel_mail AFTER UPDATE OF email,status,notifications ON members
  FOR EACH ROW WHEN (OLD.email IS DISTINCT FROM NEW.email OR NEW.status<>'ACTIVE' OR NOT NEW.notifications)
  EXECUTE FUNCTION cancel_changed_recipient();
