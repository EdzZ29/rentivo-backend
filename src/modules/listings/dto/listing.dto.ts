import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Response shapes of the catalog (contracts/openapi.yaml); used for docs and typing. */

export const PRICE_UNITS = ['HOUR', 'DAY', 'WEEK', 'MONTH'] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];
export const LISTING_BADGES = [
  'FEATURED',
  'LAST_UNIT',
  'AVAILABLE_NOW',
] as const;
export type ListingBadge = (typeof LISTING_BADGES)[number];

export class MoneyDto {
  @ApiProperty({ example: '1800.00', pattern: '^-?\\d{1,12}\\.\\d{2}$' })
  amount: string;

  @ApiProperty({ example: 'PHP' })
  currency: string;
}

export class UnitPriceDto {
  @ApiProperty({ enum: PRICE_UNITS })
  unit: PriceUnit;

  @ApiProperty({ type: MoneyDto })
  price: MoneyDto;
}

export class ImageDto {
  @ApiProperty({
    format: 'uri',
    example: 'http://localhost:4000/media/demo/cars/toyota-vios.webp',
  })
  url: string;

  @ApiProperty()
  alt: string;

  @ApiProperty({ type: Number, nullable: true })
  width: number | null;

  @ApiProperty({ type: Number, nullable: true })
  height: number | null;
}

export class GeoPointDto {
  @ApiProperty({ description: 'Approximate latitude (~110 m).' })
  lat: number;

  @ApiProperty({ description: 'Approximate longitude (~110 m).' })
  lng: number;
}

export class CategorySummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'cars-and-vehicles' })
  slug: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ example: 'car' })
  iconKey: string;
}

export class ProviderSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  slug: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty({ enum: ['INDIVIDUAL', 'BUSINESS'] })
  type: 'INDIVIDUAL' | 'BUSINESS';

  @ApiProperty()
  verified: boolean;

  @ApiProperty({ type: String, nullable: true, format: 'uri' })
  avatarUrl: string | null;
}

export class ListingCardDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  slug: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ example: '2022 · Automatic · 5 seats' })
  subtitle: string;

  @ApiProperty({ type: CategorySummaryDto })
  category: CategorySummaryDto;

  @ApiProperty({ type: ImageDto })
  image: ImageDto;

  @ApiProperty({
    type: UnitPriceDto,
    description: 'Price for the searched unit (any → day, hour, week, month).',
  })
  price: UnitPriceDto;

  @ApiProperty({ minimum: 0, maximum: 5 })
  rating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Present when lat/lng were given.',
  })
  distanceMeters: number | null;

  @ApiProperty()
  city: string;

  @ApiProperty()
  area: string;

  @ApiProperty({ type: GeoPointDto })
  location: GeoPointDto;

  @ApiProperty({ type: ProviderSummaryDto })
  provider: ProviderSummaryDto;

  @ApiProperty({ enum: LISTING_BADGES, isArray: true })
  badges: ListingBadge[];
}

export class ListingCardListDto {
  @ApiProperty({ type: [ListingCardDto] })
  data: ListingCardDto[];
}

export class CategoryCountDto {
  @ApiProperty()
  slug: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  count: number;
}

export class PriceBucketDto {
  @ApiProperty({ description: 'Whole pesos, inclusive.' })
  from: number;

  @ApiProperty({ description: 'Whole pesos, inclusive.' })
  to: number;

  @ApiProperty()
  count: number;
}

export class PriceFacetDto {
  @ApiProperty({ enum: PRICE_UNITS })
  unit: PriceUnit;

  @ApiProperty({ description: 'Whole pesos (0 when no results).' })
  min: number;

  @ApiProperty()
  max: number;

  @ApiProperty({ type: [PriceBucketDto] })
  buckets: PriceBucketDto[];
}

export class SearchFacetsDto {
  @ApiProperty({
    type: [CategoryCountDto],
    description: 'Counts per category for all filters except category.',
  })
  categories: CategoryCountDto[];

  @ApiProperty({
    type: PriceFacetDto,
    description: 'Histogram for the selected unit, all filters except price.',
  })
  price: PriceFacetDto;
}

export class PageMetaResponseDto {
  @ApiProperty() page: number;
  @ApiProperty() pageSize: number;
  @ApiProperty() totalItems: number;
  @ApiProperty() totalPages: number;
}

export class SearchListingsResponseDto {
  @ApiProperty({ type: [ListingCardDto] })
  data: ListingCardDto[];

  @ApiProperty({ type: PageMetaResponseDto })
  meta: PageMetaResponseDto;

  @ApiProperty({ type: SearchFacetsDto })
  facets: SearchFacetsDto;
}

export class ListingAttributeDto {
  @ApiProperty() key: string;
  @ApiProperty() label: string;
  @ApiProperty({
    description: 'string | number | boolean | string[]',
    oneOf: [
      { type: 'string' },
      { type: 'number' },
      { type: 'boolean' },
      { type: 'array', items: { type: 'string' } },
    ],
  })
  value: string | number | boolean | string[];
  @ApiProperty({ example: '5 seats' }) displayValue: string;
  @ApiProperty({ type: String, nullable: true }) unit: string | null;
}

export class ListingFeeDto {
  @ApiProperty() name: string;
  @ApiProperty({ type: MoneyDto }) amount: MoneyDto;
  @ApiProperty({ enum: ['ONE_TIME', 'PER_UNIT'] }) chargeType:
    'ONE_TIME' | 'PER_UNIT';
}

export class ProviderProfileDto extends ProviderSummaryDto {
  @ApiProperty({ type: String, nullable: true }) bio: string | null;
  @ApiProperty() city: string;
  @ApiProperty({ format: 'date' }) memberSince: string;
  @ApiProperty({ type: String, nullable: true, example: 'within 1 hour' })
  responseTime: string | null;
  @ApiProperty() listingCount: number;
  @ApiProperty({ minimum: 0, maximum: 5 }) ratingAverage: number;
  @ApiProperty() reviewCount: number;
}

export class ListingDetailDto extends ListingCardDto {
  @ApiProperty() description: string;
  @ApiProperty({ type: CategorySummaryDto, nullable: true })
  subcategory: CategorySummaryDto | null;
  @ApiProperty({ type: [ImageDto] }) images: ImageDto[];
  @ApiProperty({ type: [UnitPriceDto] }) prices: UnitPriceDto[];
  @ApiProperty({ type: MoneyDto, nullable: true }) deposit: MoneyDto | null;
  @ApiProperty({ type: [ListingAttributeDto] })
  attributes: ListingAttributeDto[];
  @ApiProperty({ type: [ListingFeeDto] }) fees: ListingFeeDto[];
  @ApiProperty({ type: Number, nullable: true }) minDurationHours:
    number | null;
  @ApiProperty({ type: Number, nullable: true }) maxDurationHours:
    number | null;
  @ApiProperty({ type: [String] }) policies: string[];
  @ApiProperty() unitsAvailable: number;
  @ApiProperty() availableNow: boolean;
  @ApiProperty({ format: 'date-time' }) publishedAt: string;
  @ApiPropertyOptional({ type: ProviderProfileDto })
  declare provider: ProviderProfileDto;
}
