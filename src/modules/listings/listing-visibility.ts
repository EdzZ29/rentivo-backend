import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { ProviderStatus } from '../providers/entities/provider-profile.entity.js';
import { ListingStatus } from './entities/listing.entity.js';

export interface VisibilityAliases {
  listing: string;
  category: string;
  provider: string;
}

export const DEFAULT_ALIASES: VisibilityAliases = {
  listing: 'listing',
  category: 'category',
  provider: 'provider',
};

/**
 * The one public-visibility rule (research R10, FR-008): a listing is public only when it is
 * PUBLISHED, not deleted, in an active category and owned by an active provider. Every public
 * query goes through here; anything else is "not found".
 *
 * Joins the category and provider (selecting them when `select` is true, for card mapping).
 */
export function applyPublicVisibility<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  {
    select = true,
    aliases = DEFAULT_ALIASES,
  }: { select?: boolean; aliases?: VisibilityAliases } = {},
): SelectQueryBuilder<T> {
  const { listing, category, provider } = aliases;
  const join = select ? qb.innerJoinAndSelect.bind(qb) : qb.innerJoin.bind(qb);
  join(`${listing}.category`, category, `${category}.isActive = true`);
  join(
    `${listing}.provider`,
    provider,
    `${provider}.status = :visibilityProviderStatus`,
    {
      visibilityProviderStatus: ProviderStatus.ACTIVE,
    },
  );
  return qb
    .andWhere(`${listing}.status = :visibilityListingStatus`, {
      visibilityListingStatus: ListingStatus.PUBLISHED,
    })
    .andWhere(`${listing}.deletedAt IS NULL`);
}
