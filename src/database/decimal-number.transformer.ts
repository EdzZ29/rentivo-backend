import type { ValueTransformer } from 'typeorm';

/**
 * NUMERIC columns that are measurements, not money (coordinates, rating averages): PostgreSQL
 * returns them as strings; expose them as numbers. Never use this for money — use MoneyColumn.
 */
export const decimalNumberTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};
