import {
  calculateGuidedRideSplit,
  DEFAULT_GUIDED_RIDE_COMMISSION_PERCENT,
  getGuidedRideCommissionPercent,
} from '@/lib/guided-ride-pricing';
import { getNepalDateString } from '@/lib/nepal-date';

describe('guided ride pricing', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses a 12% pilot commission by default', () => {
    vi.stubEnv('GUIDED_RIDE_COMMISSION_PERCENT', '');
    expect(getGuidedRideCommissionPercent()).toBe(DEFAULT_GUIDED_RIDE_COMMISSION_PERCENT);
    expect(calculateGuidedRideSplit(5000, getGuidedRideCommissionPercent())).toEqual({
      totalNpr: 5000,
      platformFeeNpr: 600,
      guidePayoutNpr: 4400,
      commissionPercent: 0.12,
    });
  });

  it('accepts pilot rates from 10% to 15% and rejects rates outside the pilot range', () => {
    vi.stubEnv('GUIDED_RIDE_COMMISSION_PERCENT', '0.1');
    expect(getGuidedRideCommissionPercent()).toBe(0.1);
    vi.stubEnv('GUIDED_RIDE_COMMISSION_PERCENT', '0.15');
    expect(calculateGuidedRideSplit(5000, getGuidedRideCommissionPercent()).platformFeeNpr).toBe(750);
    vi.stubEnv('GUIDED_RIDE_COMMISSION_PERCENT', '0.2');
    expect(getGuidedRideCommissionPercent()).toBe(0.12);
    expect(() => calculateGuidedRideSplit(5000, 0.2)).toThrow(/between 10% and 15%/);
  });

  it('rejects zero or fractional NPR totals', () => {
    expect(() => calculateGuidedRideSplit(0, 0.12)).toThrow(/positive whole number/);
    expect(() => calculateGuidedRideSplit(5000.5, 0.12)).toThrow(/positive whole number/);
  });
});

describe('Nepal date formatting', () => {
  it('formats dates in the Asia/Kathmandu timezone', () => {
    expect(getNepalDateString(new Date('2026-12-14T19:00:00.000Z'))).toBe('2026-12-15');
  });
});
