-- Preserve all existing campaigns, including coupon orders, on the commerce path.
ALTER TABLE campaigns
  ADD COLUMN free_recruitment boolean NOT NULL DEFAULT false,
  ADD COLUMN free_review_version integer,
  ADD CONSTRAINT free_review_campaign CHECK (free_review_version IS NULL OR
    (free_recruitment AND free_review_version > 0 AND free_review_version < version)),
  ADD CONSTRAINT free_review_snapshot FOREIGN KEY (id, free_review_version)
    REFERENCES campaign_terms (campaign_id, campaign_version);
