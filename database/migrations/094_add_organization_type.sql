ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS organization_type TEXT
  CHECK (organization_type IS NULL OR organization_type IN (
    'bike_shop',
    'community',
    'guide_operator',
    'trail_group',
    'other'
  ));

-- Classify organizations using the categories provided by the product owner.
UPDATE organizations
SET organization_type = 'bike_shop'
WHERE slug IN ('bikefarm-nepal', 'wheeloflife', 'wheel-of-life');

UPDATE organizations
SET organization_type = 'community'
WHERE slug IN ('womenincycling', 'women-in-cycling')
   OR LOWER(name) = 'womenincycling';
