import type { TrailSuitability } from '@/types';
import { TRAIL_SPORTS } from '@/services/constants/sports';

export const TRAIL_SUITABILITY_OPTIONS: Array<{ value: TrailSuitability; label: string }> =
  TRAIL_SPORTS.map(({ value, label }) => ({ value: value as TrailSuitability, label }));

const suitabilityValues = new Set<string>(
  TRAIL_SUITABILITY_OPTIONS.map((option) => option.value)
);

export function isTrailSuitability(value: unknown): value is TrailSuitability {
  return typeof value === 'string' && suitabilityValues.has(value);
}

export function normalizeTrailSuitability(value: unknown): TrailSuitability[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter(isTrailSuitability)));
}
