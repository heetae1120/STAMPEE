UPDATE admin_roles SET permissions=permissions || ARRAY['commerce.manage','finance.read','finance.reconcile','refund.review','refund.execute','finance.cost'] WHERE id='SUPER_ADMIN';
CREATE TABLE commerce_versions (
 family text NOT NULL CHECK(family IN ('product','coupon','refund')),
 code text NOT NULL, version int NOT NULL CHECK(version>0),
 spec jsonb NOT NULL, created_by text NOT NULL REFERENCES members, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(family,code,version)
);
CREATE TABLE commerce_quotes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id text NOT NULL REFERENCES organization_checks,
 buyer text NOT NULL REFERENCES members, campaign_id uuid REFERENCES campaigns,
 snapshot jsonb NOT NULL, created_at timestamptz NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE coupon_claims (
 quote_id uuid PRIMARY KEY REFERENCES commerce_quotes, organization_id text NOT NULL REFERENCES organization_checks,
 code text NOT NULL, version int NOT NULL, state text NOT NULL CHECK(state IN ('reserved','used','released','refunded')),
 changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coupon_capacity ON coupon_claims(code,state,organization_id);
CREATE TRIGGER immutable_offers BEFORE UPDATE OR DELETE ON commerce_versions FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER immutable_quotes BEFORE UPDATE OR DELETE ON commerce_quotes FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
