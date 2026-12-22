ALTER TABLE cms_entries DROP CONSTRAINT cms_entries_kind_check;
ALTER TABLE cms_entries ADD CHECK(kind IN ('notice','faq','banner','policy','guide'));
ALTER TABLE cms_entries ADD COLUMN seo jsonb NOT NULL DEFAULT '{}', ADD COLUMN schedule_id uuid,
 ADD COLUMN scheduled_for timestamptz;
CREATE UNIQUE INDEX published_slug ON cms_entries((published->>'slug')) WHERE status='published';
ALTER TABLE campaigns ADD COLUMN public_modified_at timestamptz;
CREATE FUNCTION touch_campaign() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.public_modified_at=now(); RETURN NEW; END $$;
CREATE TRIGGER campaign_modified BEFORE UPDATE OF title,state,details,channels,recruit_start,recruit_end,category
 ON campaigns FOR EACH ROW EXECUTE FUNCTION touch_campaign();
