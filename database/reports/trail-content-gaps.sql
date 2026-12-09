-- Run after migration 091 has been applied.
-- Lists approved, visible trails with one or more trail-guide fields still missing.
SELECT
  id,
  COALESCE(slug, id::text) AS trail_slug,
  name,
  location,
  location ~* '(kathmandu|pokhara)' AS focus_region,
  array_remove(ARRAY[
    CASE WHEN NULLIF(BTRIM(how_to_get_there), '') IS NULL THEN 'how to get there' END,
    CASE WHEN NULLIF(BTRIM(water_stops), '') IS NULL THEN 'water stops' END,
    CASE WHEN NULLIF(BTRIM(repair_stops), '') IS NULL THEN 'repair stops' END,
    CASE WHEN NULLIF(BTRIM(best_season), '') IS NULL THEN 'best season' END,
    CASE WHEN last_verified_at IS NULL THEN 'last verified date' END
  ], NULL) AS missing_fields
FROM trails
WHERE status = 'approved'
  AND COALESCE(is_hidden, FALSE) = FALSE
  AND (
    NULLIF(BTRIM(how_to_get_there), '') IS NULL
    OR NULLIF(BTRIM(water_stops), '') IS NULL
    OR NULLIF(BTRIM(repair_stops), '') IS NULL
    OR NULLIF(BTRIM(best_season), '') IS NULL
    OR last_verified_at IS NULL
  )
ORDER BY focus_region DESC, location, name;
