import { HttpException, HttpStatus } from '@nestjs/common';
import { AppException } from './app.exception.js';

/** A field-level validation failure (data-model.md §5 FieldError). */
export interface FieldError {
  /** JSON path of the field in the request, e.g. `address.city` or `items.0.name`. */
  field: string;
  /** Stable UPPER_SNAKE_CASE code, e.g. `REQUIRED`. */
  code: string;
  message: string;
}

/** RFC 9457 Problem Details body (api-conventions.md §6, data-model.md §5). */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance: string;
  code: string;
  traceId: string;
  errors?: FieldError[];
}

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';
export const PROBLEM_TYPE_BASE = 'https://rentivo.app/problems/';

interface StatusInfo {
  code: string;
  title: string;
  /** Default detail when the exception does not provide a safe one. */
  detail: string;
}

/** Default code and title per HTTP status for errors that don't carry their own code. */
export const STATUS_INFO: Readonly<Record<number, StatusInfo>> = {
  400: {
    code: 'MALFORMED_REQUEST',
    title: 'Malformed request',
    detail: 'The request could not be parsed.',
  },
  401: {
    code: 'UNAUTHORIZED',
    title: 'Unauthorized',
    detail: 'Authentication is required.',
  },
  403: {
    code: 'FORBIDDEN',
    title: 'Forbidden',
    detail: 'You are not allowed to perform this action.',
  },
  404: {
    code: 'NOT_FOUND',
    title: 'Not found',
    detail: 'The requested resource was not found.',
  },
  405: {
    code: 'METHOD_NOT_ALLOWED',
    title: 'Method not allowed',
    detail: 'This method is not supported for the resource.',
  },
  409: {
    code: 'CONFLICT',
    title: 'Conflict',
    detail: 'The request conflicts with the current state.',
  },
  413: {
    code: 'PAYLOAD_TOO_LARGE',
    title: 'Payload too large',
    detail: 'The request body is too large.',
  },
  415: {
    code: 'UNSUPPORTED_MEDIA_TYPE',
    title: 'Unsupported media type',
    detail: 'The content type is not supported.',
  },
  422: {
    code: 'VALIDATION_ERROR',
    title: 'Validation failed',
    detail: 'One or more fields are invalid.',
  },
  429: {
    code: 'RATE_LIMITED',
    title: 'Too many requests',
    detail: 'Too many requests. Retry later.',
  },
  500: {
    code: 'INTERNAL_ERROR',
    title: 'Internal server error',
    detail: 'An unexpected error occurred.',
  },
  503: {
    code: 'SERVICE_UNAVAILABLE',
    title: 'Service unavailable',
    detail: 'The service is temporarily unavailable.',
  },
};

const infoFor = (status: number): StatusInfo =>
  STATUS_INFO[status] ?? {
    code: `HTTP_${status}`,
    title: status >= 500 ? 'Server error' : 'Request error',
    detail:
      status >= 500
        ? STATUS_INFO[500].detail
        : 'The request could not be completed.',
  };

/** `BOOKING_DATES_UNAVAILABLE` → `https://rentivo.app/problems/booking-dates-unavailable`. */
export const problemType = (code: string): string =>
  `${PROBLEM_TYPE_BASE}${code.toLowerCase().replace(/_/g, '-')}`;

// --- Database outage detection (research R9) ---------------------------------------------

const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'EAI_AGAIN',
]);
const OUTAGE_MESSAGES = [
  'timeout exceeded when trying to connect',
  'connection terminated',
  'connection is not established',
];

const isOutageCode = (code: unknown): boolean =>
  typeof code === 'string' &&
  (NETWORK_CODES.has(code) ||
    code.startsWith('08') ||
    ['57P01', '57P02', '57P03'].includes(code));

/**
 * True when the error (or its driverError / cause / AggregateError members) means PostgreSQL
 * cannot be reached — mapped to 503 instead of 500. Constraint violations are not outages.
 */
export function isDatabaseUnavailable(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 5) return false;
  const candidate = error as {
    code?: unknown;
    message?: unknown;
    driverError?: unknown;
    cause?: unknown;
    errors?: unknown;
  };
  if (isOutageCode(candidate.code)) return true;
  if (typeof candidate.message === 'string') {
    const message = candidate.message.toLowerCase();
    if (OUTAGE_MESSAGES.some((text) => message.includes(text))) return true;
  }
  if (isDatabaseUnavailable(candidate.driverError, depth + 1)) return true;
  if (isDatabaseUnavailable(candidate.cause, depth + 1)) return true;
  if (Array.isArray(candidate.errors)) {
    return candidate.errors.some((inner) =>
      isDatabaseUnavailable(inner, depth + 1),
    );
  }
  return false;
}

// --- Mapping -------------------------------------------------------------------------------

/** body-parser errors carry `type` and `status` (`entity.parse.failed`, `entity.too.large`). */
const bodyParserStatus = (error: unknown): number | undefined => {
  const type = (error as { type?: unknown } | null)?.type;
  if (type === 'entity.parse.failed') return HttpStatus.BAD_REQUEST;
  if (type === 'entity.too.large') return HttpStatus.PAYLOAD_TOO_LARGE;
  if (type === 'encoding.unsupported' || type === 'charset.unsupported') {
    return HttpStatus.UNSUPPORTED_MEDIA_TYPE;
  }
  return undefined;
};

/** The exception's own message, used only for 4xx responses (never for 5xx). */
const clientMessage = (exception: HttpException): string | undefined => {
  const response = exception.getResponse();
  if (typeof response === 'string') return response;
  const message = (response as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message) && message.every((m) => typeof m === 'string'))
    return message.join('; ');
  return undefined;
};

export interface ProblemContext {
  /** Request path without query string. */
  instance: string;
  traceId: string;
}

/** Converts anything thrown while handling a request into a Problem Details body. */
export function toProblemDetails(
  exception: unknown,
  context: ProblemContext,
): ProblemDetails {
  const base = { instance: context.instance, traceId: context.traceId };

  if (exception instanceof AppException) {
    const info = infoFor(exception.getStatus());
    return {
      type: problemType(exception.code),
      title: exception.title ?? info.title,
      status: exception.getStatus(),
      detail: exception.detail ?? info.detail,
      code: exception.code,
      ...base,
      ...(exception.errors ? { errors: exception.errors } : {}),
    };
  }

  const parserStatus = bodyParserStatus(exception);
  if (parserStatus !== undefined) {
    const info = infoFor(parserStatus);
    return {
      type: problemType(info.code),
      title: info.title,
      status: parserStatus,
      detail: info.detail,
      code: info.code,
      ...base,
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const info = infoFor(status);
    const detail =
      status < 500 ? (clientMessage(exception) ?? info.detail) : info.detail;
    return {
      type: problemType(info.code),
      title: info.title,
      status,
      detail,
      code: info.code,
      ...base,
    };
  }

  if (isDatabaseUnavailable(exception)) {
    const info = STATUS_INFO[503];
    return {
      type: problemType(info.code),
      title: info.title,
      status: 503,
      detail: info.detail,
      code: info.code,
      ...base,
    };
  }

  const info = STATUS_INFO[500];
  return {
    type: problemType(info.code),
    title: info.title,
    status: 500,
    detail: info.detail,
    code: info.code,
    ...base,
  };
}
