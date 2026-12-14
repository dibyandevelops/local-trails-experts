DROP INDEX IF EXISTS idx_events_status_date;

ALTER TABLE events
  DROP CONSTRAINT IF EXISTS events_status_check;

ALTER TABLE events
  DROP COLUMN IF EXISTS status;
