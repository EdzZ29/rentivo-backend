import { Money } from '../../common/money/money.js';
import type {
  ListingDetailDto,
  ProviderProfileDto,
} from './dto/listing.dto.js';
import type { ListingFee } from './entities/listing-fee.entity.js';
import type { ListingImage } from './entities/listing-image.entity.js';
import type { ListingPolicy } from './entities/listing-policy.entity.js';
import type { Listing } from './entities/listing.entity.js';
import {
  allPrices,
  displayValue,
  toCategorySummary,
  toImage,
  toListingCard,
  type CardDefinition,
  type MediaConfig,
} from './listing-card.mapper.js';

export interface DetailContext {
  images: ListingImage[];
  fees: ListingFee[];
  policies: ListingPolicy[];
  provider: ProviderProfileDto;
  definitions: readonly CardDefinition[];
  config: MediaConfig;
}

/** Full public listing (FR-015): the card plus everything a guest needs to decide. */
export function toListingDetail(
  listing: Listing,
  context: DetailContext,
): ListingDetailDto {
  const card = toListingCard(listing, {
    unit: 'any',
    distanceMeters: null,
    images: context.images,
    definitions: context.definitions,
    config: context.config,
  });
  const images = [...context.images].sort((a, b) => a.position - b.position);
  return {
    ...card,
    provider: context.provider,
    description: listing.description,
    subcategory: listing.subcategory
      ? toCategorySummary(listing.subcategory)
      : null,
    images: images.map((image) =>
      toImage(image, listing.title, context.config),
    ),
    prices: allPrices(listing),
    deposit:
      listing.depositAmount === null
        ? null
        : Money.of(listing.depositAmount, listing.currency).toJSON(),
    attributes: [...context.definitions]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((definition) => listing.attributes[definition.key] !== undefined)
      .map((definition) => {
        const value = listing.attributes[definition.key];
        return {
          key: definition.key,
          label: definition.label,
          value,
          displayValue: displayValue(value, definition),
          unit: definition.unit,
        };
      }),
    fees: [...context.fees]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((fee) => ({
        name: fee.name,
        amount: Money.of(fee.amount, listing.currency).toJSON(),
        chargeType: fee.chargeType,
      })),
    minDurationHours: listing.minDurationHours,
    maxDurationHours: listing.maxDurationHours,
    policies: [...context.policies]
      .sort((a, b) => a.position - b.position)
      .map((policy) => policy.text),
    unitsAvailable: listing.unitsAvailable,
    availableNow: listing.isAvailableNow,
    publishedAt: (listing.publishedAt ?? new Date(0)).toISOString(),
  };
}
