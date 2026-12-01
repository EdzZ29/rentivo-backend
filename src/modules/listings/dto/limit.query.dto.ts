import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

/** `?limit=` for discovery lists (contract `Limit`: 1–24, default 8). */
export class DiscoveryLimitQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 24, default: 8 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  limit = 8;
}

/** `?limit=` for similar listings (1–8, default 8). */
export class SimilarLimitQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 8, default: 8 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8)
  limit = 8;
}
