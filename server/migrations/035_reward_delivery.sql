-- Existing requests predate version checks. Do not infer their version from today's catalog.
ALTER TABLE reward_redemptions ADD COLUMN item_version integer CHECK (item_version > 0);
ALTER TABLE transaction_mail ADD COLUMN retry_blocked boolean NOT NULL DEFAULT false;

-- The provider may already have accepted a sending row. Keep its claim and
-- eventual receipt, but remember a withdrawal across a subsequent opt-in.
CREATE OR REPLACE FUNCTION cancel_changed_recipient() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE transaction_mail m SET retry_blocked=true,
    state=CASE WHEN m.state='queued' THEN 'cancelled' ELSE m.state END,
    changed_at=CASE WHEN m.state='queued' THEN now() ELSE m.changed_at END
    FROM notifications n WHERE m.notification_id=n.id AND n.account_id=NEW.account_id
      AND m.state IN ('queued','sending');
  RETURN NEW;
END $$;
