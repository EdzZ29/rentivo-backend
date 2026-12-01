import { Money } from '../../common/money/money.js';
import type { BookingFeeLine, PricingUnit } from './entities/booking.entity.js';

export const UNIT_HOURS: Record<PricingUnit, number> = {
  hour: 1,
  day: 24,
  week: 168,
  /** A rental month is 30 days. */
  month: 720,
};
const UNITS: PricingUnit[] = ['hour', 'day', 'week', 'month'];
const HOUR_MS = 3_600_000;

export interface PricedListing {
  priceHour: string | null;
  priceDay: string | null;
  priceWeek: string | null;
  priceMonth: string | null;
  depositAmount: string | null;
  currency: string;
  minDurationHours: number | null;
  maxDurationHours: number | null;
}

export interface PricedFee {
  name: string;
  amount: string;
  chargeType: 'ONE_TIME' | 'PER_UNIT';
}

export interface Quote {
  durationHours: number;
  unit: PricingUnit;
  unitCount: number;
  unitPrice: Money;
  rental: Money;
  fees: BookingFeeLine[];
  feesTotal: Money;
  total: Money;
  deposit: Money | null;
}

export type QuoteProblem =
  | { code: 'PERIOD_INVALID'; message: string }
  | { code: 'DURATION_TOO_SHORT'; message: string; minHours: number }
  | { code: 'DURATION_TOO_LONG'; message: string; maxHours: number }
  | { code: 'NO_PRICE'; message: string };

const PRICE_OF: Record<PricingUnit, keyof PricedListing> = {
  hour: 'priceHour',
  day: 'priceDay',
  week: 'priceWeek',
  month: 'priceMonth',
};

const hoursLabel = (hours: number) =>
  hours % 24 === 0
    ? `${hours / 24} day${hours === 24 ? '' : 's'}`
    : `${hours} hour${hours === 1 ? '' : 's'}`;

/**
 * Prices a rental period (research: cheapest for the renter). Every unit the owner priced is
 * tried — whole units, rounded up — and the cheapest total wins (ties: fewer units). PER_UNIT
 * fees are charged per unit of the winning price; ONE_TIME fees once. The deposit is separate.
 */
export function quoteRental(
  listing: PricedListing,
  fees: readonly PricedFee[],
  start: Date,
  end: Date,
): Quote | QuoteProblem {
  const ms = end.getTime() - start.getTime();
  if (!Number.isFinite(ms) || ms <= 0) {
    return {
      code: 'PERIOD_INVALID',
      message: 'The end must be after the start.',
    };
  }
  const durationHours = Math.ceil(ms / HOUR_MS);
  if (
    listing.minDurationHours !== null &&
    durationHours < listing.minDurationHours
  ) {
    return {
      code: 'DURATION_TOO_SHORT',
      message: `The shortest rental is ${hoursLabel(listing.minDurationHours)}.`,
      minHours: listing.minDurationHours,
    };
  }
  if (
    listing.maxDurationHours !== null &&
    durationHours > listing.maxDurationHours
  ) {
    return {
      code: 'DURATION_TOO_LONG',
      message: `The longest rental is ${hoursLabel(listing.maxDurationHours)}.`,
      maxHours: listing.maxDurationHours,
    };
  }

  let best: Quote | null = null;
  for (const unit of UNITS) {
    const price = listing[PRICE_OF[unit]] as string | null;
    if (price === null) continue;
    const unitPrice = Money.of(price, listing.currency);
    const unitCount = Math.max(1, Math.ceil(durationHours / UNIT_HOURS[unit]));
    const rental = unitPrice.multiply(unitCount);
    const lines: BookingFeeLine[] = fees.map((fee) => ({
      name: fee.name,
      chargeType: fee.chargeType,
      amount: (fee.chargeType === 'PER_UNIT'
        ? Money.of(fee.amount, listing.currency).multiply(unitCount)
        : Money.of(fee.amount, listing.currency)
      ).toString(),
    }));
    const feesTotal = lines.reduce(
      (sum, line) => sum.add(Money.of(line.amount, listing.currency)),
      Money.zero(listing.currency),
    );
    const total = rental.add(feesTotal);
    if (
      !best ||
      total.compare(best.total) < 0 ||
      (total.equals(best.total) && unitCount < best.unitCount)
    ) {
      best = {
        durationHours,
        unit,
        unitCount,
        unitPrice,
        rental,
        fees: lines,
        feesTotal,
        total,
        deposit:
          listing.depositAmount === null
            ? null
            : Money.of(listing.depositAmount, listing.currency),
      };
    }
  }
  return (
    best ?? {
      code: 'NO_PRICE',
      message: 'This listing has no price set.',
    }
  );
}

export const isQuoteProblem = (
  value: Quote | QuoteProblem,
): value is QuoteProblem => 'code' in value;
