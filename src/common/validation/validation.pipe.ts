import { ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from './validation-exception.factory.js';

/**
 * Global DTO validation (constitution V, research R8):
 * - whitelist + forbidNonWhitelisted: unknown fields are rejected (422 UNKNOWN_FIELD), not ignored;
 * - transform: handlers receive DTO instances with declared types;
 * - implicit conversion off: query/path numbers need `@Type(() => Number)` explicitly.
 * Optional fields use `@ValidateIf((_, v) => v !== undefined)` so `null` is still validated.
 */
export const createValidationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    validationError: { target: false, value: false },
    exceptionFactory: validationExceptionFactory,
  });
