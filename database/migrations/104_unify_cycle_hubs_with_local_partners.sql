ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS shop_location TEXT,
  ADD COLUMN IF NOT EXISTS shop_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS shop_longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS shop_services TEXT,
  ADD COLUMN IF NOT EXISTS shop_hours TEXT,
  ADD COLUMN IF NOT EXISTS source_store_id UUID UNIQUE REFERENCES stores(id) ON DELETE SET NULL;

ALTER TABLE organizations
  DROP CONSTRAINT IF EXISTS organizations_shop_coordinates_check;

ALTER TABLE organizations
  ADD CONSTRAINT organizations_shop_coordinates_check
  CHECK (
    (shop_latitude IS NULL AND shop_longitude IS NULL)
    OR (
      shop_latitude IS NOT NULL
      AND shop_longitude IS NOT NULL
      AND
      shop_latitude BETWEEN -90 AND 90
      AND shop_longitude BETWEEN -180 AND 180
    )
  );

CREATE INDEX IF NOT EXISTS idx_organizations_cycle_hubs
  ON organizations (city, is_active)
  WHERE organization_type = 'bike_shop'
    AND shop_latitude IS NOT NULL
    AND shop_longitude IS NOT NULL;

DO $$
DECLARE
  store_row RECORD;
  partner_id UUID;
  shop_slug TEXT;
BEGIN
  FOR store_row IN
    SELECT s.*
    FROM stores s
    WHERE NOT EXISTS (
      SELECT 1 FROM organizations o WHERE o.source_store_id = s.id
    )
    ORDER BY s.created_at, s.id
  LOOP
    SELECT o.id INTO partner_id
    FROM organizations o
    WHERE o.organization_type = 'bike_shop'
      AND o.source_store_id IS NULL
      AND LOWER(BTRIM(o.name)) = LOWER(BTRIM(store_row.name))
      AND LOWER(BTRIM(COALESCE(o.city, ''))) = LOWER(BTRIM(store_row.city))
    ORDER BY o.created_at, o.id
    LIMIT 1;

    IF partner_id IS NULL THEN
      shop_slug := BTRIM(
        REGEXP_REPLACE(
          LOWER(CONCAT_WS('-', store_row.name, store_row.city)),
          '[^a-z0-9]+', '-', 'g'
        ),
        '-'
      );
      IF shop_slug = '' THEN
        shop_slug := 'bike-shop';
      END IF;
      shop_slug := LEFT(shop_slug, 62) || '-shop-' || LEFT(store_row.id::TEXT, 12);

      INSERT INTO organizations (
        slug,
        name,
        organization_type,
        city,
        country,
        website_url,
        contact_phone,
        is_verified,
        is_active,
        shop_location,
        shop_latitude,
        shop_longitude,
        shop_services,
        shop_hours,
        source_store_id
      )
      VALUES (
        shop_slug,
        store_row.name,
        'bike_shop',
        store_row.city,
        'Nepal',
        store_row.website,
        store_row.phone,
        TRUE,
        store_row.is_active,
        store_row.location,
        store_row.latitude,
        store_row.longitude,
        store_row.services,
        store_row.hours,
        store_row.id
      )
      RETURNING id INTO partner_id;
    ELSE
      UPDATE organizations
      SET source_store_id = store_row.id,
          shop_location = COALESCE(NULLIF(shop_location, ''), store_row.location),
          shop_latitude = COALESCE(shop_latitude, store_row.latitude),
          shop_longitude = COALESCE(shop_longitude, store_row.longitude),
          shop_services = COALESCE(NULLIF(shop_services, ''), store_row.services),
          shop_hours = COALESCE(NULLIF(shop_hours, ''), store_row.hours),
          contact_phone = COALESCE(NULLIF(contact_phone, ''), store_row.phone),
          website_url = COALESCE(NULLIF(website_url, ''), store_row.website),
          updated_at = NOW()
      WHERE id = partner_id;
    END IF;

    partner_id := NULL;
  END LOOP;
END;
$$;
