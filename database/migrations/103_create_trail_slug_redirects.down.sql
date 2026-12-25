DROP TRIGGER IF EXISTS trails_slug_redirects_trigger ON trails;
DROP FUNCTION IF EXISTS maintain_trail_slug_redirects();
DROP TABLE IF EXISTS trail_slug_redirects;
