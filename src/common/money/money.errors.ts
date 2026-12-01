/** A malformed amount, currency, quantity or rate. */
export class InvalidMoneyError extends Error {
  override readonly name = 'InvalidMoneyError';
}

/** An operation combined amounts in different currencies. */
export class CurrencyMismatchError extends Error {
  override readonly name = 'CurrencyMismatchError';
  constructor(left: string, right: string) {
    super(`Cannot combine ${left} with ${right}`);
  }
}

/** A result does not fit NUMERIC(14,2) (12 integer digits). */
export class MoneyOverflowError extends Error {
  override readonly name = 'MoneyOverflowError';
}
