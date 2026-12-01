import type { ValidationError } from 'class-validator';
import type { FieldError } from '../errors/problem-details.js';
import { ValidationProblemException } from '../errors/validation-problem.exception.js';

/** class-validator constraint name → stable field error code (data-model.md §5). */
const CONSTRAINT_CODES: Record<string, string> = {
  isDefined: 'REQUIRED',
  isNotEmpty: 'REQUIRED',
  isNotEmptyObject: 'REQUIRED',
  arrayNotEmpty: 'REQUIRED',
  isString: 'INVALID_TYPE',
  isInt: 'INVALID_TYPE',
  isNumber: 'INVALID_TYPE',
  isNumberString: 'INVALID_TYPE',
  isBoolean: 'INVALID_TYPE',
  isArray: 'INVALID_TYPE',
  isObject: 'INVALID_TYPE',
  isDate: 'INVALID_TYPE',
  nestedValidation: 'INVALID_TYPE',
  min: 'OUT_OF_RANGE',
  max: 'OUT_OF_RANGE',
  isPositive: 'OUT_OF_RANGE',
  isNegative: 'OUT_OF_RANGE',
  minDate: 'OUT_OF_RANGE',
  maxDate: 'OUT_OF_RANGE',
  arrayMinSize: 'TOO_SHORT',
  minLength: 'TOO_SHORT',
  arrayMaxSize: 'TOO_LONG',
  maxLength: 'TOO_LONG',
  isEmail: 'INVALID_FORMAT',
  isUrl: 'INVALID_FORMAT',
  isUuid: 'INVALID_FORMAT',
  isISO8601: 'INVALID_FORMAT',
  isDateString: 'INVALID_FORMAT',
  isPhoneNumber: 'INVALID_FORMAT',
  isDecimal: 'INVALID_FORMAT',
  matches: 'INVALID_FORMAT',
  whitelistValidation: 'UNKNOWN_FIELD',
};

/** Field code for a constraint; anything not listed is `INVALID_VALUE`. */
export const fieldCodeFor = (constraint: string): string =>
  CONSTRAINT_CODES[constraint] ?? 'INVALID_VALUE';

/** Flattens nested class-validator errors into one entry per failed rule with its JSON path. */
export function flattenValidationErrors(
  errors: ValidationError[],
  parentPath = '',
): FieldError[] {
  return errors.flatMap((error) => {
    const field = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    const own = Object.entries(error.constraints ?? {}).map(
      ([constraint, message]) => ({
        field,
        code: fieldCodeFor(constraint),
        message,
      }),
    );
    return [...own, ...flattenValidationErrors(error.children ?? [], field)];
  });
}

/** `exceptionFactory` for the global ValidationPipe: 422 with field errors (research R8). */
export const validationExceptionFactory = (
  errors: ValidationError[],
): ValidationProblemException =>
  new ValidationProblemException(flattenValidationErrors(errors));
