DROP INDEX IF EXISTS idx_events_organization_date;

ALTER TABLE events
  DROP COLUMN IF EXISTS organization_id;
