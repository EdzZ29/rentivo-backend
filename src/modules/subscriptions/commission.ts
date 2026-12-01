import { Money } from '../../common/money/money.js';

/** Neither a signed agreement rate nor a plan default rate exists for this partner. */
export class CommissionRateMissingError extends Error {
  constructor(planCode: string) {
    super(
      `No commission rate for plan "${planCode}": the partner agreement must set one`,
    );
    this.name = 'CommissionRateMissingError';
  }
}

/**
 * Rentivo's commission on one completed booking (master spec §10: calculated on the backend
 * only). `bookingTotal` is what the renter paid for the rental. Commission is contractual: the
 * rate in the partner's signed agreement wins; otherwise the plan's default rate applies (a plan
 * with a negotiated commission has none). Exact money, rounded half-up to the centavo.
 */
export function platformCommission(
  bookingTotal: Money,
  plan: { code: string; commissionRate: string | null },
  agreedRate?: string | null,
): Money {
  const rate = agreedRate ?? plan.commissionRate;
  if (rate === null) throw new CommissionRateMissingError(plan.code);
  return bookingTotal.percentage(rate);
}
