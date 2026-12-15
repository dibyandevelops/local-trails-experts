CREATE TABLE IF NOT EXISTS guided_ride_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guided_ride_request_id UUID NOT NULL UNIQUE REFERENCES guided_ride_requests(id) ON DELETE CASCADE,
  expert_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 2000),
  private_feedback TEXT CHECK (private_feedback IS NULL OR char_length(private_feedback) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_guided_ride_reviews_expert
  ON guided_ride_reviews (expert_user_id, created_at DESC);
