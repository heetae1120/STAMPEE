ALTER TABLE background_jobs ADD COLUMN render_token uuid, ADD COLUMN lease_until timestamptz,
 ADD CONSTRAINT render_lease CHECK((render_token IS NULL)=(lease_until IS NULL) AND
 (render_token IS NULL OR (kind='pdf' AND status='pending')));
