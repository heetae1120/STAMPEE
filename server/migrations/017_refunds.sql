CREATE TABLE sale_refunds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES sale_orders,
 request_key uuid NOT NULL,requested_by text NOT NULL REFERENCES members,amount int NOT NULL CHECK(amount>0),
 reason text NOT NULL,created_at timestamptz NOT NULL,context jsonb NOT NULL,
 state text NOT NULL CHECK(state IN ('requested','reviewing','processing','unknown','succeeded','rejected')),
 decision text, operator_id text REFERENCES members,started_at timestamptz,completed_at timestamptz,
 transaction_ref text UNIQUE, UNIQUE(order_id,request_key),
 CHECK(operator_id IS DISTINCT FROM requested_by),
 CHECK((state='succeeded')=(transaction_ref IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX one_open_refund ON sale_refunds(order_id) WHERE state NOT IN ('succeeded','rejected');
CREATE FUNCTION protect_sale_refund() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.state IN ('succeeded','rejected') OR
 (NEW.id,NEW.order_id,NEW.request_key,NEW.requested_by,NEW.amount,NEW.reason,NEW.created_at,NEW.context)
 IS DISTINCT FROM (OLD.id,OLD.order_id,OLD.request_key,OLD.requested_by,OLD.amount,OLD.reason,OLD.created_at,OLD.context)
 THEN RAISE EXCEPTION 'refund history immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_refund BEFORE UPDATE OR DELETE ON sale_refunds FOR EACH ROW EXECUTE FUNCTION protect_sale_refund();
CREATE TABLE sale_evidence (
 order_id uuid PRIMARY KEY REFERENCES sale_orders, requested_at timestamptz NOT NULL,requested_by text NOT NULL REFERENCES members,
 verification_version int NOT NULL,state text NOT NULL CHECK(state IN ('requested','reviewing','advised'))
);
ALTER TABLE sale_payments ADD COLUMN retry_at timestamptz;
