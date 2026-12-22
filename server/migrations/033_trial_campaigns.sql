-- Private Kakao rehearsal only. No public campaign, entitlement or reward IDs.
-- Unlinking a trial identity also erases its private activity.
CREATE TABLE trial_pairs (
  business_id text PRIMARY KEY,
  reviewer_id text UNIQUE NOT NULL,
  provider text NOT NULL DEFAULT 'kakao' CHECK(provider='kakao'),
  CHECK(business_id<>reviewer_id),
  UNIQUE(business_id,reviewer_id),
  FOREIGN KEY(business_id,provider) REFERENCES social_identities(account_id,provider) ON DELETE CASCADE,
  FOREIGN KEY(reviewer_id,provider) REFERENCES social_identities(account_id,provider) ON DELETE CASCADE
);

CREATE TABLE trial_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id text NOT NULL,
  provider text NOT NULL DEFAULT 'kakao' CHECK(provider='kakao'),
  organization_id text NOT NULL REFERENCES organizations,
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 80),
  place text NOT NULL CHECK(length(place) BETWEEN 1 AND 80),
  benefit text NOT NULL CHECK(length(benefit) BETWEEN 1 AND 200),
  mission text NOT NULL CHECK(length(mission) BETWEEN 1 AND 500),
  channel text NOT NULL CHECK(channel IN ('blog','instagram','youtube','any')),
  capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 100),
  deadline date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  UNIQUE(id,business_id),
  FOREIGN KEY(business_id,provider) REFERENCES social_identities(account_id,provider) ON DELETE CASCADE
);
CREATE INDEX trial_campaign_owner ON trial_campaigns(business_id,created_at DESC);

CREATE TABLE trial_applications (
  campaign_id uuid NOT NULL,
  business_id text NOT NULL,
  reviewer_id text NOT NULL,
  message text NOT NULL CHECK(length(message) BETWEEN 1 AND 300),
  applied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(campaign_id,reviewer_id),
  FOREIGN KEY(campaign_id,business_id) REFERENCES trial_campaigns(id,business_id) ON DELETE CASCADE,
  FOREIGN KEY(business_id,reviewer_id) REFERENCES trial_pairs(business_id,reviewer_id) ON DELETE CASCADE
);
CREATE INDEX trial_application_reviewer ON trial_applications(reviewer_id);
