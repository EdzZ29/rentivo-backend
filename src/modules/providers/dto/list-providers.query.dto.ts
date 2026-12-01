import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean } from 'class-validator';
import { DiscoveryLimitQueryDto } from '../../listings/dto/limit.query.dto.js';
import { ProviderProfileDto } from '../../listings/dto/listing.dto.js';

const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' || value === '1'
    ? true
    : value === 'false' || value === '0'
      ? false
      : value;

/** `GET /providers?verifiedOnly=&limit=` (contract `listProviders`). */
export class ListProvidersQueryDto extends DiscoveryLimitQueryDto {
  @ApiPropertyOptional({ default: true })
  @Transform(toBoolean)
  @IsBoolean()
  verifiedOnly = true;
}

export class ProviderProfileListDto {
  @ApiProperty({ type: [ProviderProfileDto] }) data: ProviderProfileDto[];
}
