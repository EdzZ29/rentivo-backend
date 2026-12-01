import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import {
  PROBLEM_CONTENT_TYPE,
  STATUS_INFO,
} from '../errors/problem-details.js';
import { FieldErrorDto, ProblemDetailsDto } from './problem-details.dto.js';

/**
 * Documents Problem Details error responses for the given statuses, e.g.
 * `@ApiProblemResponses(404, 422)`. 422 responses list `errors[]`; 429 documents Retry-After.
 */
export function ApiProblemResponses(
  ...statuses: number[]
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiExtraModels(ProblemDetailsDto, FieldErrorDto),
    ...statuses.map((status) =>
      ApiResponse({
        status,
        description: `${STATUS_INFO[status]?.title ?? 'Error'} (code ${STATUS_INFO[status]?.code ?? `HTTP_${status}`})`,
        content: {
          [PROBLEM_CONTENT_TYPE]: {
            schema: { $ref: getSchemaPath(ProblemDetailsDto) },
          },
        },
        ...(status === 429
          ? {
              headers: {
                'Retry-After': {
                  description: 'Seconds until a retry is allowed.',
                  schema: { type: 'integer' },
                },
              },
            }
          : {}),
      }),
    ),
  );
}
