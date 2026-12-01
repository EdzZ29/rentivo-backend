import { HttpStatus } from '@nestjs/common';
import { AppException } from './app.exception.js';
import type { FieldError } from './problem-details.js';

/** 422 VALIDATION_ERROR with one entry per failed field rule (api-conventions.md §6). */
export class ValidationProblemException extends AppException {
  declare readonly errors: FieldError[];

  constructor(
    errors: FieldError[],
    detail = 'One or more fields are invalid.',
  ) {
    super(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_ERROR', detail, {
      title: 'Validation failed',
      errors,
    });
  }
}
