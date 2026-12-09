ALTER TABLE trails
  DROP COLUMN IF EXISTS last_verified_at,
  DROP COLUMN IF EXISTS best_season,
  DROP COLUMN IF EXISTS repair_stops,
  DROP COLUMN IF EXISTS water_stops,
  DROP COLUMN IF EXISTS how_to_get_there;
