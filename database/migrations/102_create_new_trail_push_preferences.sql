CREATE TABLE IF NOT EXISTS new_trail_push_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  regions TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (regions <@ ARRAY['kathmandu-valley', 'pokhara']::TEXT[])
);

-- An empty region list means all regions. No row means notifications are off.
CREATE TABLE IF NOT EXISTS new_trail_push_publications (
  trail_id UUID PRIMARY KEY REFERENCES trails(id) ON DELETE CASCADE,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
