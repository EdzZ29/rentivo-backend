import type { FieldError } from '../../common/errors/problem-details.js';
import {
  BookingFieldType,
  type CategoryBookingField,
} from './entities/category-booking-field.entity.js';

export type BookingFieldDefinition = Pick<
  CategoryBookingField,
  | 'key'
  | 'label'
  | 'type'
  | 'isRequired'
  | 'requiredWhen'
  | 'options'
  | 'min'
  | 'max'
>;

export type BookingAnswer = string | number | boolean;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT_TEXT_MAX = 200;

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '');

/**
 * Checks a renter's booking answers against the category's booking fields: only known keys, the
 * right type, options from the list, bounds, and required fields (including conditional ones).
 * Returns the cleaned answers (trimmed, empty ones dropped) and field errors at `details.<key>`.
 */
export function validateBookingDetails(
  input: Record<string, unknown>,
  definitions: readonly BookingFieldDefinition[],
): { values: Record<string, BookingAnswer>; errors: FieldError[] } {
  const byKey = new Map(definitions.map((field) => [field.key, field]));
  const errors: FieldError[] = [];
  const values: Record<string, BookingAnswer> = {};
  const fail = (key: string, code: string, message: string) =>
    errors.push({ field: `details.${key}`, code, message });

  for (const key of Object.keys(input)) {
    if (!byKey.has(key))
      fail(key, 'UNKNOWN_FIELD', `${key} is not asked for this category`);
  }

  for (const field of definitions) {
    const raw = input[field.key];
    if (isEmpty(raw)) continue;
    switch (field.type) {
      case BookingFieldType.TEXT: {
        const max = field.max ?? DEFAULT_TEXT_MAX;
        if (typeof raw !== 'string')
          fail(field.key, 'INVALID_TYPE', `${field.label} must be text`);
        else if (raw.trim().length > max)
          fail(
            field.key,
            'TOO_LONG',
            `${field.label} must be at most ${max} characters`,
          );
        else values[field.key] = raw.trim();
        break;
      }
      case BookingFieldType.NUMBER: {
        if (typeof raw !== 'number' || !Number.isInteger(raw)) {
          fail(
            field.key,
            'INVALID_TYPE',
            `${field.label} must be a whole number`,
          );
        } else if (
          (field.min !== null && raw < field.min) ||
          (field.max !== null && raw > field.max)
        ) {
          fail(
            field.key,
            'OUT_OF_RANGE',
            `${field.label} must be between ${field.min ?? 0} and ${field.max ?? '∞'}`,
          );
        } else values[field.key] = raw;
        break;
      }
      case BookingFieldType.SELECT: {
        const allowed = (field.options ?? []).map((option) => option.value);
        if (typeof raw !== 'string' || !allowed.includes(raw))
          fail(
            field.key,
            'INVALID_VALUE',
            `${field.label} must be one of ${allowed.join(', ')}`,
          );
        else values[field.key] = raw;
        break;
      }
      case BookingFieldType.BOOLEAN:
        if (typeof raw !== 'boolean')
          fail(
            field.key,
            'INVALID_TYPE',
            `${field.label} must be true or false`,
          );
        else values[field.key] = raw;
        break;
      case BookingFieldType.TIME:
        if (typeof raw !== 'string' || !TIME.test(raw))
          fail(
            field.key,
            'INVALID_FORMAT',
            `${field.label} must be a time such as 14:30`,
          );
        else values[field.key] = raw;
        break;
    }
  }

  for (const field of definitions) {
    const condition = field.requiredWhen;
    const required =
      field.isRequired ||
      (condition !== null && values[condition.key] === condition.value);
    const alreadyFailed = errors.some(
      (error) => error.field === `details.${field.key}`,
    );
    if (required && !alreadyFailed && values[field.key] === undefined) {
      fail(field.key, 'REQUIRED', `${field.label} is required`);
    }
  }
  return { values, errors };
}

/** "Yes", "No", the option's label, or the value as text: for emails and the booking summary. */
export function displayBookingAnswer(
  value: BookingAnswer,
  field: Pick<CategoryBookingField, 'type' | 'options'>,
): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (field.type === BookingFieldType.SELECT) {
    return (
      field.options?.find((option) => option.value === value)?.label ??
      String(value)
    );
  }
  return String(value);
}
