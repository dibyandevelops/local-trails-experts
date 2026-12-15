DROP INDEX IF EXISTS idx_bookings_guided_ride_request;
DROP INDEX IF EXISTS idx_guided_ride_requests_active_rider_guide_date;

ALTER TABLE guided_ride_requests
  DROP COLUMN IF EXISTS guide_payout_paid_at,
  DROP COLUMN IF EXISTS guide_payout_reference,
  DROP COLUMN IF EXISTS guide_payout_admin_user_id;

ALTER TABLE bookings
  DROP COLUMN IF EXISTS guided_ride_request_id,
  DROP COLUMN IF EXISTS platform_fee_percent;

DROP TABLE IF EXISTS guided_ride_requests;
