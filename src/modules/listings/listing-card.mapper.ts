import type { AppConfig } from '../../config/app-config.js';
import { mediaUrl } from '../../common/media/media-url.js';
import { Money } from '../../common/money/money.js';
import {
  AttributeType,
  type CategoryAttribute,
} from '../categories/entities/category-attribute.entity.js';
import type { Category } from '../categories/entities/category.entity.js';
import type { ProviderProfile } from '../providers/entities/provider-profile.entity.js';
import type { AttributeValue, Listing } from './entities/listing.entity.js';
import type {
  CategorySummaryDto,
  ImageDto,
  ListingBadge,
  ListingCardDto,
  PriceUnit,
  ProviderSummaryDto,
  UnitPriceDto,
} from './dto/listing.dto.js';
import type { PriceUnitFilter } from './search/search-listings.query.dto.js';

export type MediaConfig = Pick<AppConfig, 'media'>;
/** Plain-object view of a response DTO class (mappers build object literals, not instances). */
export type Plain<T> = { [K in keyof T]: T[K] };
export type CardDefinition = Pick<
  CategoryAttribute,
  'key' | 'label' | 'type' | 'options' | 'unit' | 'showOnCard' | 'sortOrder'
>;

const UNIT_COLUMNS: Record<
  Exclude<PriceUnitFilter, 'any'>,
  keyof Pick<Listing, 'priceHour' | 'priceDay' | 'priceWeek' | 'priceMonth'>
> = {
  hour: 'priceHour',
  day: 'priceDay',
  week: 'priceWeek',
  month: 'priceMonth',
};
/** "any" shows the daily price, falling back to hourly, weekly, then monthly (spec edge cases). */
export const ANY_UNIT_ORDER = ['day', 'hour', 'week', 'month'] as const;

/** A human-readable value: option labels, units, "Yes"/"No". */
export function displayValue(
  value: AttributeValue,
  definition: Pick<CardDefinition, 'type' | 'options' | 'unit'>,
): string {
  const label = (item: string) =>
    definition.options?.find((option) => option.value === item)?.label ?? item;
  switch (definition.type) {
    case AttributeType.SINGLE_SELECT:
      return label(String(value));
    case AttributeType.MULTI_SELECT:
      return (Array.isArray(value) ? value : [String(value)])
        .map(label)
        .join(', ');
    case AttributeType.NUMBER:
      return definition.unit
        ? `${String(value)} ${definition.unit}`
        : String(value);
    case AttributeType.BOOLEAN:
      return value === true ? 'Yes' : 'No';
    default:
      return String(value);
  }
}

/** Card spec line from attributes marked "show on card", in display order (FR-013). */
export function buildSubtitle(
  attributes: Record<string, AttributeValue>,
  definitions: readonly CardDefinition[],
): string {
  return [...definitions]
    .filter(
      (definition) =>
        definition.showOnCard && attributes[definition.key] !== undefined,
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((definition) => {
      const value = attributes[definition.key];
      if (definition.type === AttributeType.BOOLEAN)
        return value === true ? [definition.label] : [];
      return [displayValue(value, definition)];
    })
    .join(' · ');
}

const money = (amount: string, currency: string) =>
  Money.of(amount, currency).toJSON();

/** Price for the requested unit, or the "any" fallback; null when the unit is not offered. */
export function pickPrice(
  listing: Pick<
    Listing,
    'priceHour' | 'priceDay' | 'priceWeek' | 'priceMonth' | 'currency'
  >,
  unit: PriceUnitFilter,
): UnitPriceDto | null {
  const units = unit === 'any' ? ANY_UNIT_ORDER : [unit];
  for (const candidate of units) {
    const amount = listing[UNIT_COLUMNS[candidate]];
    if (amount !== null && amount !== undefined) {
      return {
        unit: candidate.toUpperCase() as PriceUnit,
        price: money(amount, listing.currency),
      };
    }
  }
  return null;
}

/** Every offered price, hour → month (detail page). */
export function allPrices(
  listing: Pick<
    Listing,
    'priceHour' | 'priceDay' | 'priceWeek' | 'priceMonth' | 'currency'
  >,
): UnitPriceDto[] {
  return (['hour', 'day', 'week', 'month'] as const).flatMap(
    (unit) => pickPrice(listing, unit) ?? [],
  );
}

export const toCategorySummary = (
  category: Pick<Category, 'id' | 'slug' | 'name' | 'iconKey'>,
): CategorySummaryDto => ({
  id: category.id,
  slug: category.slug,
  name: category.name,
  iconKey: category.iconKey,
});

export const toProviderSummary = (
  provider: Pick<
    ProviderProfile,
    'id' | 'slug' | 'displayName' | 'type' | 'isVerified' | 'avatarPath'
  >,
  config: MediaConfig,
): Plain<ProviderSummaryDto> => ({
  id: provider.id,
  slug: provider.slug,
  displayName: provider.displayName,
  type: provider.type,
  verified: provider.isVerified,
  avatarUrl: provider.avatarPath ? mediaUrl(provider.avatarPath, config) : null,
});

export const toImage = (
  image: {
    path: string;
    altText: string | null;
    width: number | null;
    height: number | null;
  },
  fallbackAlt: string,
  config: MediaConfig,
): ImageDto => ({
  url: mediaUrl(image.path, config),
  alt: image.altText?.trim() || fallbackAlt,
  width: image.width,
  height: image.height,
});

/** Public coordinates are rounded to 3 decimals (~110 m) — never the exact address (FR-019). */
export const approximate = (value: number): number =>
  Math.round(value * 1000) / 1000;

export function badgesOf(
  listing: Pick<Listing, 'isFeatured' | 'unitsAvailable' | 'isAvailableNow'>,
): ListingBadge[] {
  const badges: ListingBadge[] = [];
  if (listing.isFeatured) badges.push('FEATURED');
  if (listing.unitsAvailable === 1) badges.push('LAST_UNIT');
  if (listing.isAvailableNow) badges.push('AVAILABLE_NOW');
  return badges;
}

export interface CardContext {
  unit: PriceUnitFilter;
  distanceMeters: number | null;
  /** Images to use instead of `listing.images` (detail loads them separately). */
  images?: {
    path: string;
    altText: string | null;
    width: number | null;
    height: number | null;
    position: number;
  }[];
  /** Attribute definitions of the listing's category (and subcategory). */
  definitions: readonly CardDefinition[];
  config: MediaConfig;
}

/**
 * Public listing card (FR-013). Expects `category`, `provider` and the primary image
 * (`images[0]`) to be loaded. The caller only passes listings that offer `unit`.
 */
export function toListingCard(
  listing: Listing,
  context: CardContext,
): Plain<ListingCardDto> {
  const primary = [...(context.images ?? listing.images ?? [])].sort(
    (a, b) => a.position - b.position,
  )[0];
  const price = pickPrice(listing, context.unit) ?? pickPrice(listing, 'any');
  if (!price) throw new Error(`Listing ${listing.id} has no price`);
  return {
    id: listing.id,
    slug: listing.slug,
    title: listing.title,
    subtitle: buildSubtitle(listing.attributes, context.definitions),
    category: toCategorySummary(listing.category!),
    image: primary
      ? toImage(primary, listing.title, context.config)
      : {
          url: `${context.config.media.publicBaseUrl}/media/demo/illustrations/box.svg`,
          alt: listing.title,
          width: 640,
          height: 400,
        },
    price,
    rating: Number(listing.ratingAvg),
    reviewCount: listing.reviewCount,
    distanceMeters:
      context.distanceMeters === null
        ? null
        : Math.round(context.distanceMeters / 10) * 10,
    city: listing.city,
    area: listing.area,
    location: {
      lat: approximate(listing.latitude),
      lng: approximate(listing.longitude),
    },
    provider: toProviderSummary(listing.provider!, context.config),
    badges: badgesOf(listing),
  };
}
