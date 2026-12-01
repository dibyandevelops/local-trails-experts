CREATE TABLE IF NOT EXISTS trail_feedback_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trail_id UUID NOT NULL REFERENCES trails(id) ON DELETE CASCADE,
  submitted_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL CHECK (
    report_type IN ('condition', 'hazard', 'route_correction', 'trail_details')
  ),
  details TEXT NOT NULL,
  observed_at DATE,
  proposed_route_data JSONB,
  proposed_distance_km NUMERIC(8, 2),
  proposed_elevation_gain_m INTEGER,
  proposed_estimated_time_hours NUMERIC(6, 2),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'verified', 'resolved', 'applied', 'rejected')
  ),
  moderated_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  moderated_at TIMESTAMPTZ,
  moderator_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (report_type = 'route_correction' AND proposed_route_data IS NOT NULL)
    OR (report_type <> 'route_correction' AND proposed_route_data IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_trail_feedback_recent
  ON trail_feedback_reports(trail_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trail_feedback_moderation
  ON trail_feedback_reports(status, created_at DESC);
