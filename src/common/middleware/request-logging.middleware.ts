import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import '../http/request-context.js';

const logger = new Logger('HTTP');

/** Request path without the query string (query values may contain personal data). */
export const pathOf = (req: Request): string =>
  (req.originalUrl || req.url).split('?')[0];

/**
 * One structured entry per finished request (FR-021). Never logs bodies or headers, so
 * passwords, tokens and cookies cannot leak through this logger.
 */
export function requestLoggingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs =
      Number((process.hrtime.bigint() - started) / 1000n) / 1000;
    const entry = {
      message: 'request completed',
      method: req.method,
      path: pathOf(req),
      status: res.statusCode,
      durationMs,
      traceId: req.traceId,
    };
    if (res.statusCode >= 500) logger.error(entry);
    else if (res.statusCode >= 400) logger.warn(entry);
    else logger.log(entry);
  });
  next();
}
