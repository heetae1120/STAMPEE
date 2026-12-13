CREATE TABLE sale_statements (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, reference text UNIQUE NOT NULL,
 order_id uuid NOT NULL REFERENCES sale_orders, approved int NOT NULL, cancelled int NOT NULL,
 fee int NOT NULL,expected int NOT NULL, actual int, due_date date NOT NULL,received_date date,
 created_at timestamptz NOT NULL,imported_by text NOT NULL REFERENCES members,
 CHECK ((received_date IS NULL)=(actual IS NULL)), UNIQUE NULLS NOT DISTINCT(order_id,approved,cancelled,fee,expected,actual,due_date,received_date)
);
CREATE INDEX statements_by_order ON sale_statements(order_id,id DESC);
CREATE TABLE sale_costs (
 id uuid PRIMARY KEY,order_id uuid NOT NULL REFERENCES sale_orders,category text NOT NULL,amount int NOT NULL CHECK(amount>=0),
 basis text NOT NULL CHECK(basis IN ('estimated','actual')), created_by text NOT NULL REFERENCES members,created_at timestamptz NOT NULL
);
CREATE TRIGGER immutable_statements BEFORE UPDATE OR DELETE ON sale_statements FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
CREATE TRIGGER immutable_direct_cost BEFORE UPDATE OR DELETE ON sale_costs FOR EACH ROW EXECUTE FUNCTION stampy_append_only();
