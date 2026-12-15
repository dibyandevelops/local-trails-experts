DROP INDEX IF EXISTS idx_events_accepted_trail_request;

ALTER TABLE events
  DROP COLUMN IF EXISTS accepted_trail_request_id;

ALTER TABLE platform_subscription_settings
  DROP COLUMN IF EXISTS guided_ride_payment_updated_by_admin_id,
  DROP COLUMN IF EXISTS guided_ride_payment_updated_at,
  DROP COLUMN IF EXISTS guided_ride_payment_note,
  DROP COLUMN IF EXISTS guided_ride_payment_qr_image_url;
