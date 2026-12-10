export const ORGANIZATION_TYPE_LABELS = {
  bike_shop: 'Bike shop / repair shop',
  community: 'Community / club',
  guide_operator: 'Guide / tour operator',
  trail_group: 'Trail group',
  other: 'Other',
} as const;

export type OrganizationType = keyof typeof ORGANIZATION_TYPE_LABELS;

export const ORGANIZATION_TYPES = Object.keys(ORGANIZATION_TYPE_LABELS) as OrganizationType[];

export function isOrganizationType(value: unknown): value is OrganizationType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ORGANIZATION_TYPE_LABELS, value);
}
