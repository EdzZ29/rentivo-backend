import { ConsoleLogger } from '@nestjs/common';
import type { AppConfig } from '../../config/app-config.js';

/**
 * Keys whose values are masked wherever they appear in logged objects (research R11).
 * Redaction applies to structured params, not to interpolated message strings: never put a
 * secret into a log message.
 */
export const REDACTED_KEYS = [
  'password',
  'newPassword',
  'currentPassword',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'apiKey',
  'authorization',
  'cookie',
  'set-cookie',
  'cardNumber',
  'cvv',
  'accountNumber',
];

export function createLogger(config: Pick<AppConfig, 'log'>): ConsoleLogger {
  return new ConsoleLogger({
    json: config.log.format === 'json',
    colors: config.log.format === 'pretty',
    logLevels: config.log.levels,
    redact: REDACTED_KEYS,
  });
}
