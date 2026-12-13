CREATE TABLE sale_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number text NOT NULL UNIQUE, quote_id uuid NOT NULL UNIQUE REFERENCES commerce_quotes,
 organization_id text NOT NULL REFERENCES organization_checks, buyer text NOT NULL REFERENCES members, campaign_id uuid NOT NULL REFERENCES campaigns,
 mode text NOT NULL CHECK(mode IN ('MOCK','TEST','PRODUCTION')), total int NOT NULL CHECK(total>=0), currency text NOT NULL DEFAULT 'KRW' CHECK(currency='KRW'),
 state text NOT NULL CHECK(state IN ('pending','processing','paid','partial','refunded','cancelled','expired','promotion')),
 created_at timestamptz NOT NULL, expires_at timestamptz NOT NULL, accepted_at timestamptz NOT NULL,
 UNIQUE(id,campaign_id,organization_id)
);
CREATE UNIQUE INDEX single_purchase ON sale_orders(campaign_id) WHERE state NOT IN ('cancelled','expired','refunded');
CREATE INDEX orders_by_buyer ON sale_orders(organization_id,created_at DESC);
CREATE TABLE sale_payments (
 order_id uuid PRIMARY KEY REFERENCES sale_orders, operation uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 payment_key text UNIQUE, state text NOT NULL CHECK(state IN ('created','confirming','approved','unknown','failed','partial','cancelled')),
 approved_at timestamptz, approved_amount int CHECK(approved_amount>0), receipt text, started_at timestamptz,
 CHECK((approved_at IS NULL)=(approved_amount IS NULL))
);
CREATE TABLE sale_rights (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL UNIQUE, campaign_id uuid NOT NULL, organization_id text NOT NULL,
 source text NOT NULL CHECK(source IN ('MOCK','TEST','PRODUCTION','promotion')),
 state text NOT NULL CHECK(state IN ('assigned','consumed','revoked','review_required')),
 issued_at timestamptz NOT NULL, consumed_at timestamptz,
 FOREIGN KEY(order_id,campaign_id,organization_id) REFERENCES sale_orders(id,campaign_id,organization_id)
);
CREATE UNIQUE INDEX single_entitlement ON sale_rights(campaign_id) WHERE state<>'revoked';
CREATE TABLE sale_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id uuid NOT NULL REFERENCES sale_orders, kind text NOT NULL,
 actor_id text REFERENCES members, ref text NOT NULL, amount int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL,
 UNIQUE(order_id,kind,ref)
);
CREATE TABLE sale_alerts (
 order_id uuid REFERENCES sale_orders, kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz, PRIMARY KEY(order_id,kind)
);
CREATE TABLE pg_inbox (
 digest text PRIMARY KEY, order_id uuid REFERENCES sale_orders, kind text NOT NULL,
 state text NOT NULL CHECK(state IN ('waiting','done','failed','ignored')), created_at timestamptz NOT NULL DEFAULT now(),
 attempts int NOT NULL DEFAULT 0, retry_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE simulated_pg (
 number text PRIMARY KEY, payment_key text UNIQUE NOT NULL, total int NOT NULL, approved_at timestamptz NOT NULL, operation uuid NOT NULL UNIQUE,
 cancellations jsonb NOT NULL DEFAULT '[]'
);
CREATE FUNCTION protect_sale_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR (to_jsonb(NEW)-'state') IS DISTINCT FROM (to_jsonb(OLD)-'state') THEN RAISE EXCEPTION 'order terms immutable'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_order BEFORE UPDATE OR DELETE ON sale_orders FOR EACH ROW EXECUTE FUNCTION protect_sale_order();
CREATE TRIGGER immutable_sale_events BEFORE UPDATE OR DELETE ON sale_events FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
