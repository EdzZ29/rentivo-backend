import { Money } from '../../common/money/money.js';
import {
  CommissionRateMissingError,
  platformCommission,
} from './commission.js';

const starter = { code: 'starter', commissionRate: '5.0000' };
const premium = { code: 'premium', commissionRate: null };

describe('platformCommission', () => {
  it('takes the plan default rate of the booking total', () => {
    expect(platformCommission(Money.of('5400.00'), starter).toString()).toBe(
      '270.00',
    );
  });

  it('rounds half-up to the centavo', () => {
    // 5% of 10.10 = 0.505 → 0.51
    expect(platformCommission(Money.of('10.10'), starter).toString()).toBe(
      '0.51',
    );
    // 5% of 10.09 = 0.5045 → 0.50
    expect(platformCommission(Money.of('10.09'), starter).toString()).toBe(
      '0.50',
    );
  });

  it('keeps the currency', () => {
    expect(
      platformCommission(Money.of('100.00', 'USD'), starter).currency,
    ).toBe('USD');
  });

  it('uses the agreed rate for a negotiated plan', () => {
    expect(
      platformCommission(Money.of('10000.00'), premium, '3.5').toString(),
    ).toBe('350.00');
  });

  it('lets the signed agreement override the plan default', () => {
    expect(
      platformCommission(Money.of('1000.00'), starter, '4.25').toString(),
    ).toBe('42.50');
  });

  it('falls back to the plan default when no agreement rate is stored', () => {
    expect(
      platformCommission(Money.of('1000.00'), starter, null).toString(),
    ).toBe('50.00');
  });

  it('refuses when neither the agreement nor the plan sets a rate', () => {
    expect(() => platformCommission(Money.of('1000.00'), premium)).toThrow(
      CommissionRateMissingError,
    );
    expect(() =>
      platformCommission(Money.of('1000.00'), premium, null),
    ).toThrow(CommissionRateMissingError);
  });
});
