-- Existing profiles get distinct revisions. Sessions remain the sole source
-- of ownership. The revision detects edits made from stale browser forms.
ALTER TABLE reviewer_profiles ADD COLUMN revision uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE brand_profiles ADD COLUMN revision uuid NOT NULL DEFAULT gen_random_uuid();
