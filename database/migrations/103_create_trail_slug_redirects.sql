CREATE TABLE IF NOT EXISTS trail_slug_redirects (
  slug TEXT PRIMARY KEY,
  trail_id UUID NOT NULL REFERENCES trails(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trail_slug_redirects_trail_id_idx
  ON trail_slug_redirects(trail_id);

-- Serialize slug changes and creation so a historical URL cannot be claimed
-- by another trail. Keeping the redirect in the same transaction preserves
-- the old URL only when the update succeeds.
CREATE OR REPLACE FUNCTION maintain_trail_slug_redirects()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.slug IS NOT DISTINCT FROM OLD.slug THEN
      RETURN NEW;
    END IF;
  END IF;

  PERFORM pg_advisory_xact_lock(7301849201::bigint);

  IF EXISTS (
    SELECT 1 FROM trail_slug_redirects
    WHERE slug = NEW.slug
  ) THEN
    RAISE EXCEPTION 'Trail slug is reserved'
      USING ERRCODE = '23505', CONSTRAINT = 'trail_slug_redirects_slug_key';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    INSERT INTO trail_slug_redirects (slug, trail_id)
    VALUES (OLD.slug, OLD.id)
    ON CONFLICT (slug) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trails_slug_redirects_trigger ON trails;
CREATE TRIGGER trails_slug_redirects_trigger
  BEFORE INSERT OR UPDATE OF slug ON trails
  FOR EACH ROW EXECUTE FUNCTION maintain_trail_slug_redirects();
