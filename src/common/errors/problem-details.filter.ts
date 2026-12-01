import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { pathOf } from '../middleware/request-logging.middleware.js';
import { PROBLEM_CONTENT_TYPE, toProblemDetails } from './problem-details.js';
import '../http/request-context.js';

/**
 * The only place error responses are written (constitution V, research R9). Every error —
 * thrown by handlers, pipes, guards (throttler), body parsing, or unmatched routes — becomes
 * RFC 9457 Problem Details with a stable code and the request's trace id. Unexpected errors
 * are logged in full server-side; the client gets a generic body.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const traceId = req.traceId ?? randomUUID();

    const problem = toProblemDetails(exception, {
      instance: pathOf(req),
      traceId,
    });

    if (problem.status >= 500) {
      this.logger.error({
        message: 'request failed',
        code: problem.code,
        method: req.method,
        path: problem.instance,
        traceId,
        error: exception,
      });
    }

    if (res.headersSent) return;
    res.setHeader('X-Request-Id', traceId);
    res
      .status(problem.status)
      .type(PROBLEM_CONTENT_TYPE)
      .send(JSON.stringify(problem));
  }
}
