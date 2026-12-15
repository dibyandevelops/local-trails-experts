CREATE TABLE IF NOT EXISTS guided_ride_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trail_id UUID NOT NULL REFERENCES trails(id) ON DELETE CASCADE,
  expert_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  participant_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preferred_date DATE NOT NULL,
  preferred_time VARCHAR(20),
  group_size INTEGER NOT NULL CHECK (group_size BETWEEN 1 AND 10),
  requester_phone VARCHAR(50),
  notes TEXT,
  quoted_price_npr INTEGER CHECK (quoted_price_npr IS NULL OR quoted_price_npr > 0),
  expert_response_note TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'quoted', 'declined', 'payment_pending', 'confirmed', 'cancelled', 'completed')
  ),
  commission_percent NUMERIC(5, 4) CHECK (commission_percent IS NULL OR commission_percent BETWEEN 0.10 AND 0.15),
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  guide_payout_paid_at TIMESTAMPTZ,
  guide_payout_reference VARCHAR(120),
  guide_payout_admin_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guided_ride_requests_expert
  ON guided_ride_requests (expert_user_id, status, preferred_date);

CREATE INDEX IF NOT EXISTS idx_guided_ride_requests_participant
  ON guided_ride_requests (participant_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_guided_ride_requests_trail
  ON guided_ride_requests (trail_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_guided_ride_requests_active_rider_guide_date
  ON guided_ride_requests (trail_id, expert_user_id, participant_user_id, preferred_date)
  WHERE status IN ('pending', 'quoted', 'payment_pending', 'confirmed');

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS guided_ride_request_id UUID REFERENCES guided_ride_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS platform_fee_percent NUMERIC(5, 4) NOT NULL DEFAULT 0.10
    CHECK (platform_fee_percent BETWEEN 0 AND 1);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_guided_ride_request
  ON bookings (guided_ride_request_id)
  WHERE guided_ride_request_id IS NOT NULL;
