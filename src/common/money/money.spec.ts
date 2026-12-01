import { Money } from './money.js';
import {
  CurrencyMismatchError,
  InvalidMoneyError,
  MoneyOverflowError,
} from './money.errors.js';

const php = (amount: string) => Money.of(amount);

describe('Money (SC-007)', () => {
  describe('parsing and formatting', () => {
    it.each([
      ['1250', '1250.00'],
      ['1250.5', '1250.50'],
      ['1250.05', '1250.05'],
      ['0', '0.00'],
      ['-0', '0.00'],
      ['-12.5', '-12.50'],
      ['999999999999.99', '999999999999.99'],
      ['-999999999999.99', '-999999999999.99'],
      ['007.10', '7.10'],
    ])('Money.of(%s) → %s', (input, expected) => {
      expect(php(input).toString()).toBe(expected);
    });

    it.each([
      '1.234',
      'abc',
      '',
      '1e5',
      '--1',
      '1.',
      '.5',
      '+5',
      ' 5',
      '1,000.00',
      '1000000000000',
    ])('rejects %j', (input) => {
      expect(() => php(input)).toThrow(InvalidMoneyError);
    });

    it.each(['php', 'PH', 'PESO', ''])('rejects currency %j', (currency) => {
      expect(() => Money.of('1.00', currency)).toThrow(InvalidMoneyError);
    });

    it('defaults to PHP', () => {
      expect(php('1').currency).toBe('PHP');
    });

    it('serializes to the contract Money shape', () => {
      expect(JSON.parse(JSON.stringify(Money.of('1250', 'USD')))).toEqual({
        amount: '1250.00',
        currency: 'USD',
      });
    });

    it('round-trips through minor units', () => {
      expect(Money.fromMinor(125_000n).toString()).toBe('1250.00');
      expect(php('1250.00').minor).toBe(125_000n);
    });
  });

  describe('arithmetic is exact', () => {
    it('0.10 + 0.20 = 0.30', () => {
      expect(php('0.10').add(php('0.20')).toString()).toBe('0.30');
    });

    it('subtracts into negatives', () => {
      expect(php('10.00').subtract(php('12.50')).toString()).toBe('-2.50');
    });

    it('sums many small amounts without drift', () => {
      let total = php('0');
      for (let i = 0; i < 1000; i += 1) total = total.add(php('0.01'));
      expect(total.toString()).toBe('10.00');
    });

    it('multiplies by a quantity', () => {
      expect(php('1250.75').multiply(3).toString()).toBe('3752.25');
      expect(() => php('1').multiply(1.5)).toThrow(InvalidMoneyError);
    });

    it('is immutable', () => {
      const a = php('5.00');
      a.add(php('1.00'));
      expect(a.toString()).toBe('5.00');
    });
  });

  describe('percentage with half-up rounding', () => {
    it.each([
      ['1250.00', '12.5', '156.25'],
      ['100.00', '15', '15.00'],
      ['0.10', '5', '0.01'], // 0.005 → 0.01 (half up)
      ['0.09', '5', '0.00'], // 0.0045 → 0.00
      ['0.30', '5', '0.02'], // 0.015 → 0.02
      ['0.50', '1', '0.01'], // 0.005 → 0.01
      ['-0.10', '5', '-0.01'], // -0.005 → -0.01 (half away from zero)
      ['999.99', '0.0001', '0.00'],
      ['33.33', '33.3333', '11.11'],
      ['200.00', '-10', '-20.00'],
    ])('%s × %s%% = %s', (amount, rate, expected) => {
      expect(php(amount).percentage(rate).toString()).toBe(expected);
    });

    it.each(['12.55555', 'abc', '', '1e2'])('rejects rate %j', (rate) => {
      expect(() => php('1').percentage(rate)).toThrow(InvalidMoneyError);
    });
  });

  describe('bounds', () => {
    it('refuses results beyond 12 integer digits', () => {
      expect(() => php('999999999999.99').add(php('0.01'))).toThrow(
        MoneyOverflowError,
      );
      expect(() => php('500000000000').multiply(2)).toThrow(MoneyOverflowError);
      expect(() => php('-999999999999.99').subtract(php('0.01'))).toThrow(
        MoneyOverflowError,
      );
    });
  });

  describe('currencies', () => {
    it('refuses to mix currencies', () => {
      const usd = Money.of('1.00', 'USD');
      expect(() => php('1.00').add(usd)).toThrow(CurrencyMismatchError);
      expect(() => php('1.00').subtract(usd)).toThrow(CurrencyMismatchError);
      expect(() => php('1.00').compare(usd)).toThrow(CurrencyMismatchError);
    });
  });

  describe('comparison', () => {
    it('compares and tests sign', () => {
      expect(php('1.00').compare(php('2.00'))).toBe(-1);
      expect(php('2.00').compare(php('2.00'))).toBe(0);
      expect(php('3.00').compare(php('2.00'))).toBe(1);
      expect(php('2.00').equals(php('2'))).toBe(true);
      expect(php('-0.01').isNegative()).toBe(true);
      expect(php('0').isZero()).toBe(true);
    });
  });
});
