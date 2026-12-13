-- Serialize writers on the existing wallet row. Deferred verification lets the
-- portable restore import a complete ledger in an arbitrary row order.
CREATE FUNCTION lock_debit_wallet() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM stamp_wallets WHERE account_id=NEW.account_id FOR NO KEY UPDATE;
 RETURN NEW;
END $$;
CREATE TRIGGER ledger_debit_lock BEFORE INSERT ON stamp_ledger
 FOR EACH ROW WHEN (NEW.amount<0) EXECUTE FUNCTION lock_debit_wallet();

CREATE FUNCTION check_wallet_total() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (SELECT sum(amount) FROM stamp_ledger WHERE account_id=NEW.account_id)<0 THEN
   RAISE EXCEPTION 'Insufficient wallet balance' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER ledger_nonnegative AFTER INSERT ON stamp_ledger
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.amount<0) EXECUTE FUNCTION check_wallet_total();
