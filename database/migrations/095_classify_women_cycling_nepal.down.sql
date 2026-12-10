UPDATE organizations
SET organization_type = NULL
WHERE slug = 'women-cycling-nepal'
  AND organization_type = 'community';
