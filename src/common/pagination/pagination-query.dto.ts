import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Matches, Max, Min, ValidateIf } from 'class-validator';

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;

/**
 * `?page=&pageSize=&sort=` (api-conventions.md §7, data-model.md §6). Extend it in list query
 * DTOs; each endpoint whitelists its sortable fields with `parseSort()`.
 */
export class PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
    default: DEFAULT_PAGE_SIZE,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize = DEFAULT_PAGE_SIZE;

  @ApiPropertyOptional({
    description:
      'Field name; prefix with "-" for descending. Allowed fields are listed per endpoint.',
    example: '-createdAt',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Matches(/^-?[a-zA-Z][a-zA-Z0-9]*$/, {
    message: 'sort must be a field name, optionally prefixed with "-"',
  })
  sort?: string;
}
