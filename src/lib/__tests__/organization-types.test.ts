import { isOrganizationType, ORGANIZATION_TYPE_LABELS } from '@/lib/organization-types';

describe('organization types', () => {
  it('accepts the supported primary categories', () => {
    expect(isOrganizationType('bike_shop')).toBe(true);
    expect(isOrganizationType('community')).toBe(true);
    expect(isOrganizationType('guide_operator')).toBe(true);
    expect(isOrganizationType('trail_group')).toBe(true);
    expect(isOrganizationType('other')).toBe(true);
  });

  it('rejects unknown values and provides human-readable labels', () => {
    expect(isOrganizationType('shop')).toBe(false);
    expect(isOrganizationType(null)).toBe(false);
    expect(ORGANIZATION_TYPE_LABELS.bike_shop).toBe('Bike shop / repair shop');
  });
});
