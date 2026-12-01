import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidateIf,
  type ValidatorConstraintInterface,
  ValidatorConstraint,
} from 'class-validator';
import type { FieldError } from '../../../common/errors/problem-details.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';

export const PRICE_UNIT_FILTERS = [
  'any',
  'hour',
  'day',
  'week',
  'month',
] as const;
export type PriceUnitFilter = (typeof PRICE_UNIT_FILTERS)[number];
export const SEARCH_SORTS = [
  'relevance',
  'distance',
  'price',
  '-price',
  '-rating',
  '-publishedAt',
] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const optional = () => ValidateIf((_, value: unknown) => value !== undefined);
const toBoolean = ({ value }: { value: unknown }) => {
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return value;
};

/** `attr` must be a flat object of ≤ 20 string values of ≤ 200 characters (research R8). */
@ValidatorConstraint({ name: 'attributeFilterRecord' })
class AttributeFilterRecord implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return false;
    const entries = Object.entries(value);
    return (
      entries.length <= 20 &&
      entries.every(
        ([key, item]) =>
          /^[a-zA-Z][a-zA-Z0-9]{0,39}$/.test(key) &&
          typeof item === 'string' &&
          item.length <= 200,
      )
    );
  }

  defaultMessage(): string {
    return 'attr must map up to 20 attribute keys to text values, e.g. attr[transmission]=automatic';
  }
}

/** Query of GET /api/v1/listings (contract `searchListings`). */
export class SearchListingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    maxLength: 100,
    description: 'Keyword: title, description, area, city, provider name.',
  })
  @optional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    description: 'Category slug.',
    example: 'cars-and-vehicles',
  })
  @optional()
  @Matches(SLUG, { message: 'category must be a category slug' })
  category?: string;

  @ApiPropertyOptional({
    description: 'Subcategory slug (requires category).',
    example: 'cars-suv',
  })
  @optional()
  @Matches(SLUG, { message: 'subcategory must be a category slug' })
  subcategory?: string;

  @ApiPropertyOptional({ maxLength: 80, example: 'Cebu City' })
  @optional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional({
    minimum: -90,
    maximum: 90,
    description: 'Requires lng.',
  })
  @optional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({
    minimum: -180,
    maximum: 180,
    description: 'Requires lat.',
  })
  @optional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng?: number;

  @ApiPropertyOptional({
    minimum: 0.5,
    maximum: 100,
    default: 10,
    description: 'Requires lat and lng.',
  })
  @optional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.5)
  @Max(100)
  radiusKm?: number;

  @ApiPropertyOptional({ enum: PRICE_UNIT_FILTERS, default: 'any' })
  @IsIn(PRICE_UNIT_FILTERS)
  unit: PriceUnitFilter = 'any';

  @ApiPropertyOptional({
    minimum: 0,
    description: 'Whole pesos for the selected unit.',
  })
  @optional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  minPrice?: number;

  @ApiPropertyOptional({
    minimum: 0,
    description: 'Whole pesos; must be >= minPrice.',
  })
  @optional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  maxPrice?: number;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string' },
    description:
      'Attribute filters (requires category): attr[transmission]=automatic, attr[seats]=5..7, attr[withDriver]=true.',
  })
  @optional()
  @IsObject()
  @Validate(AttributeFilterRecord)
  attr?: Record<string, string>;

  @ApiPropertyOptional({ minimum: 0, maximum: 5 })
  @optional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional({ default: false })
  @Transform(toBoolean)
  @IsBoolean()
  verifiedOnly = false;

  @ApiPropertyOptional({ default: false })
  @Transform(toBoolean)
  @IsBoolean()
  availableNow = false;

  @ApiPropertyOptional({
    enum: SEARCH_SORTS,
    description:
      'Default: relevance with q, distance with lat/lng, otherwise -publishedAt.',
  })
  @optional()
  @IsIn(SEARCH_SORTS)
  declare sort?: SearchSort;
}

const combination = (field: string, message: string): FieldError => ({
  field,
  code: 'INVALID_COMBINATION',
  message,
});

/** Cross-field rules the decorators cannot express (FR-012); empty when consistent. */
export function searchCombinationErrors(
  query: SearchListingsQueryDto,
): FieldError[] {
  const errors: FieldError[] = [];
  const hasLat = query.lat !== undefined;
  const hasLng = query.lng !== undefined;
  if (hasLat && !hasLng)
    errors.push(combination('lng', 'lng is required with lat'));
  if (hasLng && !hasLat)
    errors.push(combination('lat', 'lat is required with lng'));
  if (query.radiusKm !== undefined && !(hasLat && hasLng)) {
    errors.push(combination('radiusKm', 'radiusKm requires lat and lng'));
  }
  if (query.sort === 'distance' && !(hasLat && hasLng)) {
    errors.push(combination('sort', 'sort=distance requires lat and lng'));
  }
  if (
    query.minPrice !== undefined &&
    query.maxPrice !== undefined &&
    query.maxPrice < query.minPrice
  ) {
    errors.push(
      combination(
        'maxPrice',
        'maxPrice must be greater than or equal to minPrice',
      ),
    );
  }
  if (query.subcategory !== undefined && query.category === undefined) {
    errors.push(combination('subcategory', 'subcategory requires category'));
  }
  return errors;
}
