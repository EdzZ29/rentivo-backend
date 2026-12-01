import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import '../http/request-context.js';

export const TRACE_ID_HEADER = 'X-Request-Id';
const SAFE_ID = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Registered first, so every response — including 401/403/429 from guards and parser errors —
 * carries a trace id (research R10). A client-supplied id is reused only when well-formed.
 * NestJS Observe adopts the same incoming id, so local logs and traces correlate.
 */
export function traceIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header(TRACE_ID_HEADER);
  const traceId = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  req.traceId = traceId;
  res.setHeader(TRACE_ID_HEADER, traceId);
  next();
}
