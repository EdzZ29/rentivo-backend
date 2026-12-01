import type { ValidationError } from 'class-validator';
import { ValidationProblemException } from '../errors/validation-problem.exception.js';
import {
  flattenValidationErrors,
  validationExceptionFactory,
} from './validation-exception.factory.js';

const error = (
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError => ({ property, constraints, children, value: undefined });

describe('flattenValidationErrors', () => {
  it('reports one entry per failed rule with the JSON path', () => {
    const errors = flattenValidationErrors([
      error('address', undefined, [
        error('city', { isString: 'city must be a string' }),
      ]),
      error('items', undefined, [
        error('0', undefined, [
          error('name', { isNotEmpty: 'name should not be empty' }),
        ]),
      ]),
    ]);
    expect(errors).toEqual([
      {
        field: 'address.city',
        code: 'INVALID_TYPE',
        message: 'city must be a string',
      },
      {
        field: 'items.0.name',
        code: 'REQUIRED',
        message: 'name should not be empty',
      },
    ]);
  });

  it.each([
    ['isDefined', 'REQUIRED'],
    ['isNotEmpty', 'REQUIRED'],
    ['isString', 'INVALID_TYPE'],
    ['isInt', 'INVALID_TYPE'],
    ['isBoolean', 'INVALID_TYPE'],
    ['nestedValidation', 'INVALID_TYPE'],
    ['min', 'OUT_OF_RANGE'],
    ['max', 'OUT_OF_RANGE'],
    ['minLength', 'TOO_SHORT'],
    ['maxLength', 'TOO_LONG'],
    ['isEmail', 'INVALID_FORMAT'],
    ['matches', 'INVALID_FORMAT'],
    ['isUuid', 'INVALID_FORMAT'],
    ['whitelistValidation', 'UNKNOWN_FIELD'],
    ['isIn', 'INVALID_VALUE'],
    ['someCustomRule', 'INVALID_VALUE'],
  ])('maps constraint %s to %s', (constraint, code) => {
    const [first] = flattenValidationErrors([
      error('field', { [constraint]: 'message' }),
    ]);
    expect(first.code).toBe(code);
  });

  it('keeps every failed rule of one field', () => {
    const errors = flattenValidationErrors([
      error('pageSize', {
        isInt: 'pageSize must be an integer',
        max: 'pageSize must not exceed 100',
      }),
    ]);
    expect(errors.map((e) => e.code)).toEqual(['INVALID_TYPE', 'OUT_OF_RANGE']);
  });
});

describe('validationExceptionFactory', () => {
  it('returns a 422 ValidationProblemException carrying the field errors', () => {
    const exception = validationExceptionFactory([
      error('title', { isNotEmpty: 'title should not be empty' }),
    ]);
    expect(exception).toBeInstanceOf(ValidationProblemException);
    expect(exception.getStatus()).toBe(422);
    expect(exception.code).toBe('VALIDATION_ERROR');
    expect(exception.errors).toEqual([
      {
        field: 'title',
        code: 'REQUIRED',
        message: 'title should not be empty',
      },
    ]);
  });
});
