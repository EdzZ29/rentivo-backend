import { NotFoundException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import {
  PROBLEM_CONTENT_TYPE,
  toProblemDetails,
} from '../errors/problem-details.js';
import { pathOf } from './request-logging.middleware.js';
import '../http/request-context.js';

/**
 * Nest attaches its not-found handling under the global `/api` prefix, so paths outside it (e.g.
 * `/`) would get Express's HTML 404. Everything the API serves lives under `/api`; answer
 * anything else with the standard Problem Details 404 (FR-017).
 */
export function outsideApiNotFoundMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const path = pathOf(req);
  if (path === '/api' || path.startsWith('/api/')) {
    next();
    return;
  }
  const problem = toProblemDetails(new NotFoundException(), {
    instance: path,
    traceId: req.traceId ?? '',
  });
  res
    .status(problem.status)
    .type(PROBLEM_CONTENT_TYPE)
    .send(JSON.stringify(problem));
}
