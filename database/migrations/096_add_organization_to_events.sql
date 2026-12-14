ALTER TABLE events
  ADD COLUMN IF NOT EXISTS organization_id UUID
    REFERENCES organizations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_events_organization_date
  ON events (organization_id, event_date)
  WHERE organization_id IS NOT NULL;
