export const NEW_TRAIL_REGIONS = [
  { value: 'kathmandu-valley', label: 'Kathmandu Valley' },
  { value: 'pokhara', label: 'Pokhara' },
] as const;

export type NewTrailRegion = (typeof NEW_TRAIL_REGIONS)[number]['value'];

export function isNewTrailRegion(value: unknown): value is NewTrailRegion {
  return NEW_TRAIL_REGIONS.some((region) => region.value === value);
}

export function getNewTrailRegion(location: string): NewTrailRegion | null {
  if (/\b(kathmandu|lalitpur|bhaktapur|godawari|godavari|nagarkot|chandragiri)\b/i.test(location)) {
    return 'kathmandu-valley';
  }
  if (/\b(pokhara|kaski|begnas|sarangkot)\b/i.test(location)) return 'pokhara';
  return null;
}
