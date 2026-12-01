import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { AttributeValue } from '../../listings/entities/listing.entity.js';
import { ListingStatus } from '../../listings/entities/listing.entity.js';
import { FeeChargeType } from '../../listings/entities/listing-fee.entity.js';
import { MoneyDto } from '../../listings/dto/listing.dto.js';

const optional = () => ValidateIf((_, value: unknown) => value !== undefined);
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const trimEach = ({ value }: { value: unknown }) =>
  Array.isArray(value)
    ? value.map((item) => (typeof item === 'string' ? item.trim() : item))
    : value;

/** A peso amount as a decimal string: up to 9 whole digits and 2 decimals, e.g. "1500" or "1499.50". */
const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;
const amount = () =>
  Matches(AMOUNT, {
    message: '$property must be an amount such as 1500 or 1499.50',
  });
const SLUG = /^[a-z0-9-]{1,80}$/;

export const MAX_FEES = 10;
export const MAX_POLICIES = 15;
/** One year, in hours. */
export const MAX_DURATION_HOURS = 8760;

export class ListingPricesInputDto {
  @ApiPropertyOptional({ example: '350', description: 'Price per hour.' })
  @optional()
  @IsString()
  @amount()
  hour?: string;

  @ApiPropertyOptional({ example: '2500', description: 'Price per day.' })
  @optional()
  @IsString()
  @amount()
  day?: string;

  @ApiPropertyOptional({ example: '15000', description: 'Price per week.' })
  @optional()
  @IsString()
  @amount()
  week?: string;

  @ApiPropertyOptional({ example: '50000', description: 'Price per month.' })
  @optional()
  @IsString()
  @amount()
  month?: string;
}

export class ListingFeeInputDto {
  @ApiProperty({ minLength: 2, maxLength: 60, example: 'Cleaning fee' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @ApiProperty({ example: '500' })
  @IsString()
  @amount()
  amount: string;

  @ApiProperty({
    enum: FeeChargeType,
    description:
      'ONE_TIME per booking, or PER_UNIT per hour/day/week/month booked.',
  })
  @IsEnum(FeeChargeType)
  chargeType: FeeChargeType;
}

/** Everything an owner enters for a listing: details, pricing and rental rules. */
export class OwnerListingInputDto {
  @ApiProperty({
    example: 'cars-and-vehicles',
    description: 'Top-level category slug.',
  })
  @IsString()
  @Matches(SLUG, { message: 'categorySlug must be a category slug' })
  categorySlug: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'sedans',
    description:
      'Subcategory slug (a child of the category). Omit or null for none.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsString()
  @Matches(SLUG, { message: 'subcategorySlug must be a category slug' })
  subcategorySlug?: string | null;

  @ApiProperty({
    minLength: 5,
    maxLength: 120,
    example: 'Toyota Vios 1.3 XLE 2022',
  })
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(120)
  title: string;

  @ApiProperty({ minLength: 20, maxLength: 4000 })
  @Transform(trim)
  @IsString()
  @MinLength(20)
  @MaxLength(4000)
  description: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'Category attribute values by key (see the category’s attributes): string, number, boolean or string[].',
    example: { seats: 5, transmission: 'automatic' },
  })
  @IsObject()
  attributes: Record<string, AttributeValue>;

  @ApiProperty({
    type: ListingPricesInputDto,
    description: 'At least one price above zero.',
  })
  @IsObject()
  @ValidateNested()
  @Type(() => ListingPricesInputDto)
  prices: ListingPricesInputDto;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '3000',
    description: 'Refundable security deposit. Omit or null for none.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsString()
  @amount()
  deposit?: string | null;

  @ApiProperty({ type: [ListingFeeInputDto], maxItems: MAX_FEES })
  @IsArray()
  @ArrayMaxSize(MAX_FEES)
  @ValidateNested({ each: true })
  @Type(() => ListingFeeInputDto)
  fees: ListingFeeInputDto[];

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: MAX_DURATION_HOURS,
    description: 'Shortest rental, in hours. Omit or null for no minimum.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_DURATION_HOURS)
  minDurationHours?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: MAX_DURATION_HOURS,
    description: 'Longest rental, in hours. Omit or null for no maximum.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsInt()
  @Min(1)
  @Max(MAX_DURATION_HOURS)
  maxDurationHours?: number | null;

  @ApiProperty({
    minimum: 1,
    maximum: 999,
    description: 'How many identical units you rent out.',
  })
  @IsInt()
  @Min(1)
  @Max(999)
  unitsAvailable: number;

  @ApiProperty({ minLength: 2, maxLength: 80, example: 'Cebu City' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city: string;

  @ApiProperty({
    minLength: 2,
    maxLength: 80,
    example: 'Lahug',
    description: 'Barangay, district or landmark.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  area: string;

  @ApiProperty({
    minimum: -90,
    maximum: 90,
    example: 10.333,
    description: 'Exact pick-up point; public pages show it rounded.',
  })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: 123.897 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  longitude: number;

  @ApiProperty({
    type: [String],
    maxItems: MAX_POLICIES,
    description: 'Rental rules, in order (3–300 characters each).',
    example: ['Valid driver’s license required at pick-up.', 'No smoking.'],
  })
  @Transform(trimEach)
  @IsArray()
  @ArrayMaxSize(MAX_POLICIES)
  @IsString({ each: true })
  @MinLength(3, { each: true })
  @MaxLength(300, { each: true })
  policies: string[];

  @ApiProperty({
    description:
      'true sends the listing to Rentivo for review before it goes public; false keeps it as a draft.',
  })
  @IsBoolean()
  submitForReview: boolean;
}

export class OwnerListingPricesDto {
  @ApiProperty({ type: MoneyDto, nullable: true }) hour: MoneyDto | null;
  @ApiProperty({ type: MoneyDto, nullable: true }) day: MoneyDto | null;
  @ApiProperty({ type: MoneyDto, nullable: true }) week: MoneyDto | null;
  @ApiProperty({ type: MoneyDto, nullable: true }) month: MoneyDto | null;
}

export class OwnerListingFeeDto {
  @ApiProperty() name: string;
  @ApiProperty({ type: MoneyDto }) amount: MoneyDto;
  @ApiProperty({ enum: FeeChargeType }) chargeType: FeeChargeType;
}

export class OwnerCategoryRefDto {
  @ApiProperty() slug: string;
  @ApiProperty() name: string;
}

/** One of the owner's own listings, in any status, with everything needed to edit it. */
export class OwnerListingDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() slug: string;
  @ApiProperty({ enum: ListingStatus }) status: ListingStatus;
  @ApiProperty({
    description: 'The owner may still edit it (DRAFT or PENDING_REVIEW).',
  })
  editable: boolean;
  @ApiProperty() title: string;
  @ApiProperty() description: string;
  @ApiProperty({ type: OwnerCategoryRefDto }) category: OwnerCategoryRefDto;
  @ApiProperty({ type: OwnerCategoryRefDto, nullable: true })
  subcategory: OwnerCategoryRefDto | null;
  @ApiProperty({ type: 'object', additionalProperties: true })
  attributes: Record<string, AttributeValue>;
  @ApiProperty({ type: OwnerListingPricesDto }) prices: OwnerListingPricesDto;
  @ApiProperty({ type: MoneyDto, nullable: true }) deposit: MoneyDto | null;
  @ApiProperty({ type: [OwnerListingFeeDto] }) fees: OwnerListingFeeDto[];
  @ApiProperty({ type: Number, nullable: true }) minDurationHours:
    number | null;
  @ApiProperty({ type: Number, nullable: true }) maxDurationHours:
    number | null;
  @ApiProperty() unitsAvailable: number;
  @ApiProperty() city: string;
  @ApiProperty() area: string;
  @ApiProperty() latitude: number;
  @ApiProperty() longitude: number;
  @ApiProperty({ type: [String] }) policies: string[];
  @ApiProperty({ format: 'date-time' }) createdAt: string;
  @ApiProperty({ format: 'date-time' }) updatedAt: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  publishedAt: string | null;
}

export class OwnerListingListDto {
  @ApiProperty({ type: [OwnerListingDto] }) data: OwnerListingDto[];
}
