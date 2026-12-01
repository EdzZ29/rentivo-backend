import { Column, type ColumnOptions, type ValueTransformer } from 'typeorm';
import { Money } from './money.js';

/**
 * PostgreSQL returns NUMERIC as a string; keep it a string end to end, normalized to exactly two
 * decimals, and validate it on the way in (data-model.md §4, persistence).
 */
export const moneyAmountTransformer: ValueTransformer = {
  to: (value: string | null | undefined) =>
    value === null || value === undefined ? value : Money.of(value).toString(),
  from: (value: string | null) =>
    value === null ? null : Money.of(value).toString(),
};

/** `numeric(14,2)` amount column. Store the currency in a sibling `char(3)` column. */
export function MoneyColumn(
  options: Omit<
    ColumnOptions,
    'type' | 'precision' | 'scale' | 'transformer'
  > = {},
): PropertyDecorator {
  return Column({
    ...options,
    type: 'numeric',
    precision: 14,
    scale: 2,
    transformer: moneyAmountTransformer,
  });
}
