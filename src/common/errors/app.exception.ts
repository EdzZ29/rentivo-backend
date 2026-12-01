import { HttpException } from '@nestjs/common';
import type { FieldError } from './problem-details.js';

export interface AppExceptionOptions {
  title?: string;
  errors?: FieldError[];
  cause?: unknown;
}

/**
 * Throw this for every expected business error. Its `code` is stable and documented in the
 * feature's contract (constitution V); the global filter renders it as Problem Details.
 *
 * @example throw new AppException(409, 'BOOKING_DATES_UNAVAILABLE', 'The dates are already booked.');
 */
export class AppException extends HttpException {
  readonly title?: string;
  readonly errors?: FieldError[];

  constructor(
    status: number,
    readonly code: string,
    readonly detail?: string,
    options: AppExceptionOptions = {},
  ) {
    super({ code, detail }, status, { cause: options.cause });
    if (!/^[A-Z][A-Z0-9_]*$/.test(code)) {
      throw new Error(
        `AppException code must be UPPER_SNAKE_CASE, got "${code}"`,
      );
    }
    this.title = options.title;
    this.errors = options.errors;
  }
}
