import { describe, expect, it } from 'vitest';
import { isValidTrailVerificationDate, normalizeTrailContentText } from '../trail-content';

describe('trail content validation', () => {
  it('trims optional details and treats blanks as missing', () => {
    expect(normalizeTrailContentText('  Water tap near the start  ', 'water_stops')).toEqual({
      value: 'Water tap near the start',
      error: null,
    });
    expect(normalizeTrailContentText('  ', 'water_stops')).toEqual({ value: null, error: null });
  });

  it('rejects details over the field limit', () => {
    expect(normalizeTrailContentText('x'.repeat(1001), 'water_stops').error).toBeTruthy();
    expect(normalizeTrailContentText({ unexpected: true }, 'water_stops').error).toBeTruthy();
  });

  it('accepts real dates through today and rejects invalid or future dates', () => {
    const now = new Date('2026-12-09T12:00:00.000Z');
    expect(isValidTrailVerificationDate('2026-12-09', now)).toBe(true);
    expect(isValidTrailVerificationDate('2026-02-29', now)).toBe(false);
    expect(isValidTrailVerificationDate('2026-12-10', now)).toBe(false);
    expect(isValidTrailVerificationDate('', now)).toBe(true);
  });
});
