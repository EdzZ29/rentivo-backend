import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ProviderType } from '../../providers/entities/provider-profile.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** The owner's public profile: who renters book from (owner onboarding). */
export class UpsertOwnerProfileDto {
  @ApiProperty({
    enum: ProviderType,
    description: 'INDIVIDUAL for a person, BUSINESS for a company or shop.',
  })
  @IsEnum(ProviderType)
  type: ProviderType;

  @ApiProperty({
    minLength: 2,
    maxLength: 100,
    example: 'Juan’s Car Rentals',
    description: 'The name renters see on listings.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  displayName: string;

  @ApiProperty({ minLength: 2, maxLength: 80, example: 'Cebu City' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 500,
    description: 'A short introduction. Omit or null for none.',
  })
  @Transform(trim)
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(500)
  bio?: string | null;
}

export class OwnerProfileDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ description: 'Public profile address: /providers/{slug}.' })
  slug: string;
  @ApiProperty({ enum: ProviderType }) type: ProviderType;
  @ApiProperty() displayName: string;
  @ApiProperty() city: string;
  @ApiProperty({ type: String, nullable: true }) bio: string | null;
  @ApiProperty({ description: 'Verified by Rentivo.' }) verified: boolean;
  @ApiProperty({ format: 'date' }) memberSince: string;
}
