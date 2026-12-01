import {
  CurrencyMismatchError,
  InvalidMoneyError,
  MoneyOverflowError,
} from './money.errors.js';

export const DEFAULT_CURRENCY = 'PHP';

/** Exclusive bound for minor units: NUMERIC(14,2) holds up to 12 integer digits. */
const MAX_MINOR = 10n ** 14n;
const AMOUNT = /^(-)?(\d{1,12})(?:\.(\d{1,2}))?$/;
const RATE = /^(-)?(\d{1,6})(?:\.(\d{1,4}))?$/;
const CURRENCY = /^[A-Z]{3}$/;
const RATE_SCALE = 10_000n; // rates carry up to 4 decimals

/** Divides and rounds half away from zero ("half-up" for both signs, documented in R18). */
function roundDivide(numerator: bigint, divisor: bigint): bigint {
  const negative = numerator < 0n;
  const absolute = negative ? -numerator : numerator;
  let quotient = absolute / divisor;
  if ((absolute % divisor) * 2n >= divisor) quotient += 1n;
  return negative ? -quotient : quotient;
}

/**
 * Exact money (constitution VIII, data-model.md §4): an immutable amount in integer minor units
 * (centavos) plus an ISO 4217 currency. Never uses floating point. API form:
 * `{ "amount": "1250.00", "currency": "PHP" }`.
 */
export class Money {
  private constructor(
    /** Amount in minor units (e.g. centavos). */
    readonly minor: bigint,
    readonly currency: string,
  ) {
    if (minor <= -MAX_MINOR || minor >= MAX_MINOR) {
      throw new MoneyOverflowError('Amount exceeds 12 integer digits');
    }
    Object.freeze(this);
  }

  /** Parses a decimal string such as `"1250"`, `"1250.5"` or `"-12.50"`. */
  static of(amount: string, currency: string = DEFAULT_CURRENCY): Money {
    const match = AMOUNT.exec(amount);
    if (!match)
      throw new InvalidMoneyError(
        'Amount must be a decimal with at most 2 fraction digits',
      );
    Money.assertCurrency(currency);
    const [, sign, whole, fraction = ''] = match;
    const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
    return new Money(sign && minor !== 0n ? -minor : minor, currency);
  }

  static fromMinor(minor: bigint, currency: string = DEFAULT_CURRENCY): Money {
    Money.assertCurrency(currency);
    return new Money(minor, currency);
  }

  static zero(currency: string = DEFAULT_CURRENCY): Money {
    return Money.fromMinor(0n, currency);
  }

  private static assertCurrency(currency: string): void {
    if (!CURRENCY.test(currency))
      throw new InvalidMoneyError('Currency must be an ISO 4217 code');
  }

  private assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency)
      throw new CurrencyMismatchError(this.currency, other.currency);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.minor + other.minor, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.minor - other.minor, this.currency);
  }

  /** Multiplies by a whole quantity (units, days, hours). */
  multiply(quantity: number): Money {
    if (!Number.isSafeInteger(quantity))
      throw new InvalidMoneyError('Quantity must be an integer');
    return new Money(this.minor * BigInt(quantity), this.currency);
  }

  /**
   * `rate` percent of this amount, e.g. `percentage('12.5')` for a 12.5 % commission. The rate
   * is a decimal string with up to 4 fraction digits; the result is rounded half-up to 2 decimals.
   */
  percentage(rate: string): Money {
    const match = RATE.exec(rate);
    if (!match)
      throw new InvalidMoneyError(
        'Rate must be a decimal with at most 4 fraction digits',
      );
    const [, sign, whole, fraction = ''] = match;
    const scaled = BigInt(whole) * RATE_SCALE + BigInt(fraction.padEnd(4, '0'));
    const signedRate = sign ? -scaled : scaled;
    return new Money(
      roundDivide(this.minor * signedRate, 100n * RATE_SCALE),
      this.currency,
    );
  }

  /** -1, 0 or 1. */
  compare(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other);
    if (this.minor === other.minor) return 0;
    return this.minor < other.minor ? -1 : 1;
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.minor === other.minor;
  }

  isZero(): boolean {
    return this.minor === 0n;
  }

  isNegative(): boolean {
    return this.minor < 0n;
  }

  /** Always two fraction digits: `"1250.00"`, `"-12.50"`. */
  toString(): string {
    const negative = this.minor < 0n;
    const absolute = negative ? -this.minor : this.minor;
    const whole = absolute / 100n;
    const fraction = (absolute % 100n).toString().padStart(2, '0');
    return `${negative ? '-' : ''}${whole}.${fraction}`;
  }

  toJSON(): { amount: string; currency: string } {
    return { amount: this.toString(), currency: this.currency };
  }
}
