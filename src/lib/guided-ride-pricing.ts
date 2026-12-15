export const DEFAULT_GUIDED_RIDE_COMMISSION_PERCENT = 0.12;
export const MIN_GUIDED_RIDE_COMMISSION_PERCENT = 0.1;
export const MAX_GUIDED_RIDE_COMMISSION_PERCENT = 0.15;

export function getGuidedRideCommissionPercent() {
  const configured = Number(process.env.GUIDED_RIDE_COMMISSION_PERCENT);
  if (
    Number.isFinite(configured) &&
    configured >= MIN_GUIDED_RIDE_COMMISSION_PERCENT &&
    configured <= MAX_GUIDED_RIDE_COMMISSION_PERCENT
  ) {
    return configured;
  }
  return DEFAULT_GUIDED_RIDE_COMMISSION_PERCENT;
}

export function calculateGuidedRideSplit(totalNpr: number, commissionPercent: number) {
  if (!Number.isInteger(totalNpr) || totalNpr <= 0) {
    throw new Error('Total price must be a positive whole number of NPR.');
  }
  if (
    !Number.isFinite(commissionPercent) ||
    commissionPercent < MIN_GUIDED_RIDE_COMMISSION_PERCENT ||
    commissionPercent > MAX_GUIDED_RIDE_COMMISSION_PERCENT
  ) {
    throw new Error('Commission must be between 10% and 15%.');
  }

  const platformFeeNpr = Math.round(totalNpr * commissionPercent);
  return {
    totalNpr,
    platformFeeNpr,
    guidePayoutNpr: totalNpr - platformFeeNpr,
    commissionPercent,
  };
}
