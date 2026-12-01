import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { AppException } from './app.exception.js';
import { isDatabaseUnavailable, toProblemDetails } from './problem-details.js';
import { ValidationProblemException } from './validation-problem.exception.js';

const context = { instance: '/api/v1/things', traceId: 'trace-1' };

describe('toProblemDetails', () => {
  it.each([
    [new BadRequestException('Unexpected token'), 400, 'MALFORMED_REQUEST'],
    [new UnauthorizedException(), 401, 'UNAUTHORIZED'],
    [new ForbiddenException(), 403, 'FORBIDDEN'],
    [new NotFoundException('Cannot GET /api/v1/x'), 404, 'NOT_FOUND'],
    [new ConflictException(), 409, 'CONFLICT'],
    [new PayloadTooLargeException(), 413, 'PAYLOAD_TOO_LARGE'],
    [new ThrottlerException(), 429, 'RATE_LIMITED'],
    [new ServiceUnavailableException(), 503, 'SERVICE_UNAVAILABLE'],
    [new HttpException('teapot', 418), 418, 'HTTP_418'],
  ])('maps %o to %i %s', (exception, status, code) => {
    const problem = toProblemDetails(exception, context);
    expect(problem.status).toBe(status);
    expect(problem.code).toBe(code);
    expect(problem.type).toBe(
      `https://rentivo.app/problems/${code.toLowerCase().replace(/_/g, '-')}`,
    );
    expect(problem.title).toEqual(expect.any(String));
    expect(problem.instance).toBe('/api/v1/things');
    expect(problem.traceId).toBe('trace-1');
    expect(problem.errors).toBeUndefined();
  });

  it('maps body-parser errors by their type', () => {
    const parse = Object.assign(new Error('Unexpected token } in JSON'), {
      type: 'entity.parse.failed',
      status: 400,
    });
    const tooLarge = Object.assign(new Error('request entity too large'), {
      type: 'entity.too.large',
      status: 413,
    });
    expect(toProblemDetails(parse, context)).toMatchObject({
      status: 400,
      code: 'MALFORMED_REQUEST',
    });
    expect(toProblemDetails(tooLarge, context)).toMatchObject({
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
    });
  });

  it('keeps the code and field errors of a validation problem', () => {
    const problem = toProblemDetails(
      new ValidationProblemException([
        { field: 'title', code: 'REQUIRED', message: 'title is required' },
      ]),
      context,
    );
    expect(problem).toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      title: 'Validation failed',
      errors: [
        { field: 'title', code: 'REQUIRED', message: 'title is required' },
      ],
    });
  });

  it('passes through the code and detail of an AppException', () => {
    const problem = toProblemDetails(
      new AppException(
        409,
        'BOOKING_DATES_UNAVAILABLE',
        'The dates are already booked.',
      ),
      context,
    );
    expect(problem).toMatchObject({
      status: 409,
      code: 'BOOKING_DATES_UNAVAILABLE',
      detail: 'The dates are already booked.',
      type: 'https://rentivo.app/problems/booking-dates-unavailable',
    });
  });

  it('hides the details of unexpected errors', () => {
    const problem = toProblemDetails(
      new Error('relation "users" does not exist at SELECT * ...'),
      context,
    );
    expect(problem).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(JSON.stringify(problem)).not.toContain('relation');
    expect(JSON.stringify(problem)).not.toContain('SELECT');
  });

  it('hides the message of a 5xx HttpException', () => {
    const problem = toProblemDetails(
      new HttpException('pool exhausted at db.internal:5432', 500),
      context,
    );
    expect(problem.detail).not.toContain('db.internal');
  });

  it.each([
    Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:3000'), {
      code: 'ECONNREFUSED',
    }),
    Object.assign(new Error('Query failed'), {
      driverError: { code: '57P01' },
    }),
    Object.assign(new Error('Query failed'), {
      driverError: { code: '08006' },
    }),
    new Error('timeout exceeded when trying to connect'),
    new Error('Connection terminated unexpectedly'),
    Object.assign(
      new AggregateError([
        Object.assign(new Error('x'), { code: 'ECONNREFUSED' }),
      ]),
      {},
    ),
  ])('maps database connection failure %# to 503', (error) => {
    expect(isDatabaseUnavailable(error)).toBe(true);
    expect(toProblemDetails(error, context)).toMatchObject({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
    });
  });

  it('does not treat a constraint violation as an outage', () => {
    const uniqueViolation = Object.assign(new Error('duplicate key'), {
      driverError: { code: '23505' },
    });
    expect(isDatabaseUnavailable(uniqueViolation)).toBe(false);
    expect(toProblemDetails(uniqueViolation, context).status).toBe(500);
  });
});
