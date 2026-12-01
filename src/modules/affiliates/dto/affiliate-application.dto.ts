import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsUrl,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  AffiliateApplicationStatus,
  PROMOTIONAL_CHANNELS,
  type PromotionalChannel,
} from '../../auth/entities/affiliate-application.entity.js';

const optional = () => ValidateIf((_, value: unknown) => value !== undefined);
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateAffiliateApplicationDto {
  @ApiProperty({
    enum: PROMOTIONAL_CHANNELS,
    isArray: true,
    description: 'Where the affiliate will promote Rentivo.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(PROMOTIONAL_CHANNELS.length)
  @ArrayUnique()
  @IsIn(PROMOTIONAL_CHANNELS, { each: true })
  promotionalChannels: PromotionalChannel[];

  @ApiPropertyOptional({
    maxLength: 500,
    example: 'https://instagram.com/yourhandle',
  })
  @optional()
  @Transform(trim)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  websiteUrl?: string;
}

export class AffiliateApplicationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: AffiliateApplicationStatus })
  status: AffiliateApplicationStatus;

  @ApiProperty({ enum: PROMOTIONAL_CHANNELS, isArray: true })
  promotionalChannels: PromotionalChannel[];

  @ApiProperty({ type: String, nullable: true })
  websiteUrl: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}
