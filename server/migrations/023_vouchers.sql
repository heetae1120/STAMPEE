ALTER TABLE reward_items ADD COLUMN digital boolean NOT NULL DEFAULT false,
 ADD COLUMN supplier text NOT NULL DEFAULT '', ADD COLUMN payer text NOT NULL DEFAULT '',
 ADD CHECK (NOT digital OR (supplier<>'' AND payer<>''));
ALTER TABLE reward_redemptions ADD COLUMN digital boolean NOT NULL DEFAULT false,
 ADD COLUMN supplier text NOT NULL DEFAULT '', ADD COLUMN payer text NOT NULL DEFAULT '';
CREATE TABLE reward_vouchers (
 redemption_id uuid PRIMARY KEY REFERENCES reward_redemptions,
 fingerprint text NOT NULL UNIQUE, ciphertext text NOT NULL, issued_at timestamptz NOT NULL DEFAULT now(),
 used_at timestamptz, used_by text REFERENCES accounts,
 CHECK ((used_at IS NULL)=(used_by IS NULL))
);
