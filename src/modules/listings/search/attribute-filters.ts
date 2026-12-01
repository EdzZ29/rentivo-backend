import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { FieldError } from '../../../common/errors/problem-details.js';
import { ValidationProblemException } from '../../../common/errors/validation-problem.exception.js';
import {
  AttributeType,
  type CategoryAttribute,
} from '../../categories/entities/category-attribute.entity.js';

export type FilterableAttribute = Pick<
  CategoryAttribute,
  'key' | 'type' | 'isFilterable' | 'options'
>;

export type AttributeFilter =
  | { kind: 'in'; key: string; values: string[]; multi: boolean }
  | { kind: 'range'; key: string; min?: number; max?: number }
  | { kind: 'bool'; key: string; value: boolean };

const NUMBER = '\\d+(?:\\.\\d+)?';
const RANGE = new RegExp(`^(${NUMBER})?\\.\\.(${NUMBER})?$`);
const SINGLE = new RegExp(`^${NUMBER}$`);

/**
 * Validates `attr[...]` query values against the category's filterable attributes (research R8)
 * and returns typed filters. `definitions` is null when no category was given. Throws a 422 with
 * every problem: INVALID_COMBINATION (no category), UNKNOWN_FIELD, INVALID_VALUE.
 */
export function parseAttributeFilters(
  raw: Record<string, string> | undefined,
  definitions: readonly FilterableAttribute[] | null,
): AttributeFilter[] {
  const entries = Object.entries(raw ?? {});
  if (entries.length === 0) return [];
  if (!definitions) {
    throw new ValidationProblemException([
      {
        field: 'attr',
        code: 'INVALID_COMBINATION',
        message: 'attribute filters require a category',
      },
    ]);
  }
  const byKey = new Map(
    definitions
      .filter((d) => d.isFilterable && d.type !== AttributeType.TEXT)
      .map((d) => [d.key, d]),
  );
  const errors: FieldError[] = [];
  const filters: AttributeFilter[] = [];
  const invalid = (key: string, message: string) =>
    errors.push({ field: `attr.${key}`, code: 'INVALID_VALUE', message });

  for (const [key, value] of entries) {
    const definition = byKey.get(key);
    if (!definition) {
      errors.push({
        field: `attr.${key}`,
        code: 'UNKNOWN_FIELD',
        message: `${key} is not a filter of this category`,
      });
      continue;
    }
    switch (definition.type) {
      case AttributeType.SINGLE_SELECT:
      case AttributeType.MULTI_SELECT: {
        const allowed = new Set(
          (definition.options ?? []).map((option) => option.value),
        );
        const values = [
          ...new Set(
            value
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean),
          ),
        ];
        if (values.length === 0 || values.some((item) => !allowed.has(item))) {
          invalid(
            key,
            `${key} must be one or more of: ${[...allowed].join(', ')}`,
          );
        } else {
          filters.push({
            kind: 'in',
            key,
            values,
            multi: definition.type === AttributeType.MULTI_SELECT,
          });
        }
        break;
      }
      case AttributeType.NUMBER: {
        const text = value.trim();
        if (SINGLE.test(text)) {
          filters.push({
            kind: 'range',
            key,
            min: Number(text),
            max: Number(text),
          });
          break;
        }
        const match = RANGE.exec(text);
        const min = match?.[1] !== undefined ? Number(match[1]) : undefined;
        const max = match?.[2] !== undefined ? Number(match[2]) : undefined;
        if (
          !match ||
          (min === undefined && max === undefined) ||
          (min !== undefined && max !== undefined && min > max)
        ) {
          invalid(
            key,
            `${key} must be a number or a range such as 5..7, 5.. or ..7`,
          );
        } else {
          filters.push({ kind: 'range', key, min, max });
        }
        break;
      }
      case AttributeType.BOOLEAN:
        if (value !== 'true' && value !== 'false')
          invalid(key, `${key} must be true or false`);
        else filters.push({ kind: 'bool', key, value: value === 'true' });
        break;
    }
  }
  if (errors.length > 0) throw new ValidationProblemException(errors);
  return filters;
}

/**
 * Adds the filters as parameterized conditions on `${alias}.attributes` (research R3, R7). Keys
 * come from validated definitions and are still bound as parameters, never concatenated.
 */
export function applyAttributeFilters<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  filters: readonly AttributeFilter[],
  alias = 'listing',
): SelectQueryBuilder<T> {
  filters.forEach((filter, index) => {
    const key = `attrKey${index}`;
    const column = `${alias}.attributes`;
    if (filter.kind === 'in') {
      qb.andWhere(
        filter.multi
          ? `(${column} -> :${key}) ?| ARRAY[:...attrValues${index}]::text[]`
          : `(${column} ->> :${key}) IN (:...attrValues${index})`,
        { [key]: filter.key, [`attrValues${index}`]: filter.values },
      );
    } else if (filter.kind === 'range') {
      if (filter.min !== undefined) {
        qb.andWhere(`(${column} ->> :${key})::numeric >= :attrMin${index}`, {
          [key]: filter.key,
          [`attrMin${index}`]: filter.min,
        });
      }
      if (filter.max !== undefined) {
        qb.andWhere(`(${column} ->> :${key})::numeric <= :attrMax${index}`, {
          [key]: filter.key,
          [`attrMax${index}`]: filter.max,
        });
      }
    } else {
      qb.andWhere(`(${column} ->> :${key}) = :attrBool${index}`, {
        [key]: filter.key,
        [`attrBool${index}`]: String(filter.value),
      });
    }
  });
  return qb;
}
