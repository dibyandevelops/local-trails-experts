ALTER TABLE platform_subscription_settings
  ADD COLUMN IF NOT EXISTS guided_ride_payment_qr_image_url TEXT,
  ADD COLUMN IF NOT EXISTS guided_ride_payment_note TEXT,
  ADD COLUMN IF NOT EXISTS guided_ride_payment_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS guided_ride_payment_updated_by_admin_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS accepted_trail_request_id UUID;

CREATE INDEX IF NOT EXISTS idx_events_accepted_trail_request
  ON events (accepted_trail_request_id)
  WHERE accepted_trail_request_id IS NOT NULL;
