import { isQuoteProblem, quoteRental, type PricedListing } from './pricing.js';

const listing = (overrides: Partial<PricedListing> = {}): PricedListing => ({
  priceHour: null,
  priceDay: '2500.00',
  priceWeek: '15000.00',
  priceMonth: null,
  depositAmount: '3000.00',
  currency: 'PHP',
  minDurationHours: null,
  maxDurationHours: null,
  ...overrides,
});
const at = (iso: string) => new Date(iso);
const START = at('2026-12-03T10:00:00+08:00');

describe('quoteRental', () => {
  it('charges whole days, rounded up, plus fees; the deposit is separate', () => {
    const quote = quoteRental(
      listing(),
      [
        { name: 'Delivery', amount: '500.00', chargeType: 'ONE_TIME' },
        { name: 'Driver', amount: '1000.00', chargeType: 'PER_UNIT' },
      ],
      START,
      at('2026-12-06T11:00:00+08:00'), // 3 days and 1 hour → 4 days
    );
    if (isQuoteProblem(quote)) throw new Error(quote.message);
    expect(quote.unit).toBe('day');
    expect(quote.unitCount).toBe(4);
    expect(quote.rental.toString()).toBe('10000.00');
    expect(quote.fees.map((fee) => fee.amount)).toEqual(['500.00', '4000.00']);
    expect(quote.total.toString()).toBe('14500.00');
    expect(quote.deposit?.toString()).toBe('3000.00');
  });

  it('picks the cheapest unit for the renter', () => {
    const quote = quoteRental(
      listing(),
      [],
      START,
      at('2026-12-09T10:00:00+08:00'),
    ); // 6 days
    if (isQuoteProblem(quote)) throw new Error(quote.message);
    expect(quote.unit).toBe('week');
    expect(quote.total.toString()).toBe('15000.00');
  });

  it('uses hours when they are cheaper for a short rental', () => {
    const quote = quoteRental(
      listing({ priceHour: '350.00' }),
      [],
      START,
      at('2026-12-03T13:00:00+08:00'),
    );
    if (isQuoteProblem(quote)) throw new Error(quote.message);
    expect(quote).toMatchObject({ unit: 'hour', unitCount: 3 });
    expect(quote.total.toString()).toBe('1050.00');
  });

  it('enforces the minimum and maximum rental', () => {
    expect(
      quoteRental(
        listing({ minDurationHours: 48 }),
        [],
        START,
        at('2026-12-04T10:00:00+08:00'),
      ),
    ).toMatchObject({
      code: 'DURATION_TOO_SHORT',
      message: 'The shortest rental is 2 days.',
    });
    expect(
      quoteRental(
        listing({ maxDurationHours: 5 }),
        [],
        START,
        at('2026-12-04T10:00:00+08:00'),
      ),
    ).toMatchObject({
      code: 'DURATION_TOO_LONG',
      message: 'The longest rental is 5 hours.',
    });
  });

  it('refuses an empty or reversed period', () => {
    expect(quoteRental(listing(), [], START, START)).toMatchObject({
      code: 'PERIOD_INVALID',
    });
  });
});
