import { ValidationProblemException } from '../errors/validation-problem.exception.js';
import type { Page } from './page.dto.js';

export interface PageRequest {
  page: number;
  pageSize: number;
}

/** TypeORM `skip`/`take` for a page request. */
export const toSkipTake = ({
  page,
  pageSize,
}: PageRequest): { skip: number; take: number } => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

/** Wraps one page of items with its `meta`. A page past the end yields empty `data`. */
export function buildPage<T>(
  data: T[],
  totalItems: number,
  { page, pageSize }: PageRequest,
): Page<T> {
  return {
    data,
    meta: {
      page,
      pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pageSize),
    },
  };
}

export type SortOrder<Field extends string> = Partial<
  Record<Field, 'ASC' | 'DESC'>
>;

/**
 * Turns `?sort=-createdAt` into a TypeORM `order` object, accepting only whitelisted fields so
 * clients cannot sort by (and probe) arbitrary columns. Unknown fields → 422 on `sort`.
 */
export function parseSort<Field extends string>(
  sort: string | undefined,
  allowed: readonly Field[],
  fallback: SortOrder<Field> = {},
): SortOrder<Field> {
  if (sort === undefined) return fallback;
  const descending = sort.startsWith('-');
  const field = (descending ? sort.slice(1) : sort) as Field;
  if (!allowed.includes(field)) {
    throw new ValidationProblemException([
      {
        field: 'sort',
        code: 'INVALID_VALUE',
        message: `sort must be one of: ${allowed.map((name) => `${name}, -${name}`).join(', ')}`,
      },
    ]);
  }
  return { [field]: descending ? 'DESC' : 'ASC' } as SortOrder<Field>;
}
