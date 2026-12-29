UPDATE stores s
SET name = o.name,
    city = COALESCE(o.city, s.city),
    location = COALESCE(o.shop_location, s.location),
    latitude = COALESCE(o.shop_latitude, s.latitude),
    longitude = COALESCE(o.shop_longitude, s.longitude),
    services = COALESCE(o.shop_services, s.services),
    hours = COALESCE(o.shop_hours, s.hours),
    phone = COALESCE(o.contact_phone, s.phone),
    website = COALESCE(o.website_url, s.website),
    is_active = o.is_active,
    updated_at = NOW()
FROM organizations o
WHERE o.source_store_id = s.id;

INSERT INTO stores (
  id,
  name,
  city,
  location,
  latitude,
  longitude,
  services,
  hours,
  phone,
  website,
  is_active,
  created_at,
  updated_at
)
SELECT
  o.id,
  o.name,
  COALESCE(o.city, 'Unknown'),
  o.shop_location,
  o.shop_latitude,
  o.shop_longitude,
  o.shop_services,
  o.shop_hours,
  o.contact_phone,
  o.website_url,
  o.is_active,
  o.created_at,
  NOW()
FROM organizations o
WHERE o.organization_type = 'bike_shop'
  AND o.source_store_id IS NULL
  AND o.shop_location IS NOT NULL
  AND o.shop_latitude IS NOT NULL
  AND o.shop_longitude IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM stores s
    WHERE LOWER(BTRIM(s.name)) = LOWER(BTRIM(o.name))
      AND LOWER(BTRIM(s.city)) = LOWER(BTRIM(COALESCE(o.city, 'Unknown')))
      AND LOWER(BTRIM(s.location)) = LOWER(BTRIM(o.shop_location))
  )
ON CONFLICT (id) DO NOTHING;

DROP INDEX IF EXISTS idx_organizations_cycle_hubs;
ALTER TABLE organizations
  DROP CONSTRAINT IF EXISTS organizations_shop_coordinates_check,
  DROP COLUMN IF EXISTS source_store_id,
  DROP COLUMN IF EXISTS shop_hours,
  DROP COLUMN IF EXISTS shop_services,
  DROP COLUMN IF EXISTS shop_longitude,
  DROP COLUMN IF EXISTS shop_latitude,
  DROP COLUMN IF EXISTS shop_location;
