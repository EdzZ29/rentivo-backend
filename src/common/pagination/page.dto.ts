import { ApiProperty } from '@nestjs/swagger';

/** `meta` of every paginated response (api-conventions.md §7). */
export class PageMetaDto {
  @ApiProperty({ minimum: 1, example: 1 })
  page: number;

  @ApiProperty({ minimum: 1, maximum: 100, example: 20 })
  pageSize: number;

  @ApiProperty({ minimum: 0, example: 134 })
  totalItems: number;

  @ApiProperty({ minimum: 0, example: 7 })
  totalPages: number;
}

/** `{ data, meta }` — the paginated collection shape. */
export interface Page<T> {
  data: T[];
  meta: PageMetaDto;
}
