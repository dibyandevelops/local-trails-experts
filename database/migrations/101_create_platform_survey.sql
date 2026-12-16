CREATE TABLE IF NOT EXISTS platform_survey_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audience_roles TEXT[] NOT NULL CHECK (cardinality(audience_roles) BETWEEN 1 AND 3),
  satisfaction_rating SMALLINT NOT NULL CHECK (satisfaction_rating BETWEEN 1 AND 5),
  desired_features TEXT[] NOT NULL DEFAULT '{}',
  ride_intent VARCHAR(16) CHECK (ride_intent IS NULL OR ride_intent IN ('yes', 'maybe', 'not_now')),
  ride_types TEXT[] NOT NULL DEFAULT '{}',
  guide_listing_intent VARCHAR(16) CHECK (guide_listing_intent IS NULL OR guide_listing_intent IN ('yes', 'maybe', 'not_now')),
  organization_listing_intent VARCHAR(16) CHECK (organization_listing_intent IS NULL OR organization_listing_intent IN ('yes', 'maybe', 'not_now')),
  other_feedback TEXT CHECK (other_feedback IS NULL OR char_length(other_feedback) <= 1200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_survey_responses_created
  ON platform_survey_responses (created_at DESC);
