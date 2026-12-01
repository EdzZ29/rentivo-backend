import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { FieldError, ProblemDetails } from '../errors/problem-details.js';

/** Documentation shape of FieldError (data-model.md §5). */
export class FieldErrorDto implements FieldError {
  @ApiProperty({
    example: 'address.city',
    description: 'JSON path of the invalid field.',
  })
  field: string;

  @ApiProperty({
    example: 'REQUIRED',
    description: 'Stable UPPER_SNAKE_CASE field error code.',
  })
  code: string;

  @ApiProperty({ example: 'city should not be empty' })
  message: string;
}

/** Documentation shape of RFC 9457 Problem Details (api-conventions.md §6). */
export class ProblemDetailsDto implements ProblemDetails {
  @ApiProperty({
    example: 'https://rentivo.app/problems/validation-error',
    format: 'uri',
  })
  type: string;

  @ApiProperty({ example: 'Validation failed' })
  title: string;

  @ApiProperty({ example: 422 })
  status: number;

  @ApiPropertyOptional({ example: 'One or more fields are invalid.' })
  detail?: string;

  @ApiProperty({ example: '/api/v1/bookings' })
  instance: string;

  @ApiProperty({
    example: 'VALIDATION_ERROR',
    description: 'Stable machine-readable code.',
  })
  code: string;

  @ApiProperty({
    example: '4bf92f3577b34da6',
    description: 'Equals the X-Request-Id header.',
  })
  traceId: string;

  @ApiPropertyOptional({
    type: [FieldErrorDto],
    description: 'Present only for 422.',
  })
  errors?: FieldErrorDto[];
}
