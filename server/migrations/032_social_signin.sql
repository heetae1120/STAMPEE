-- Do not assign a placeholder email or mark an address verified on OAuth signup.
-- Existing email accounts keep the original constraint, including all admins.
ALTER TABLE members ADD COLUMN social_verified_at timestamptz;
ALTER TABLE members ALTER COLUMN email DROP NOT NULL;
ALTER TABLE members ADD CONSTRAINT member_contact_type CHECK (
  (email IS NOT NULL AND social_verified_at IS NULL)
  OR (email IS NULL AND social_verified_at IS NOT NULL AND verified_at IS NULL
      AND role IN ('business','reviewer') AND status <> 'EMAIL_UNVERIFIED')
);
ALTER TABLE login_sessions ADD COLUMN social_reauth_at timestamptz;
