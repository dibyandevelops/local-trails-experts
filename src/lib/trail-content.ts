export const TRAIL_CONTENT_LIMITS = {
  how_to_get_there: 2000,
  water_stops: 1000,
  repair_stops: 1000,
  best_season: 500,
} as const;

export type TrailContentField = keyof typeof TRAIL_CONTENT_LIMITS;

export function normalizeTrailVerificationDate(value: unknown) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  }
  if (typeof value !== 'string') return '';
  const normalized = value.trim();
  return /^\d{4}-\d{2}-\d{2}/.test(normalized) ? normalized.slice(0, 10) : '';
}

export function normalizeTrailContentText(value: unknown, field: TrailContentField) {
  if (value === null || value === undefined) return { value: null, error: null };
  if (typeof value !== 'string') return { value: null, error: 'Enter text for this field.' };

  const normalized = value.trim();
  if (!normalized) return { value: null, error: null };
  if (normalized.length > TRAIL_CONTENT_LIMITS[field]) {
    return {
      value: null,
      error: `Keep this field under ${TRAIL_CONTENT_LIMITS[field]} characters.`,
    };
  }

  return { value: normalized, error: null };
}

export function isValidTrailVerificationDate(value: unknown, now = new Date()) {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false;
  }

  return date <= new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
