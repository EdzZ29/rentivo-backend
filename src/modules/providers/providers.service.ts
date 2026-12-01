import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { type DataSource, In } from 'typeorm';
import { AppConfig } from '../../config/app-config.js';
import type { ProviderProfileDto } from '../listings/dto/listing.dto.js';
import { Listing } from '../listings/entities/listing.entity.js';
import { toProviderSummary } from '../listings/listing-card.mapper.js';
import { applyPublicVisibility } from '../listings/listing-visibility.js';
import {
  ProviderProfile,
  ProviderStatus,
} from './entities/provider-profile.entity.js';

export interface ProviderStats {
  listingCount: number;
  reviewCount: number;
  /** Review-weighted average over the provider's visible listings (0 without reviews). */
  ratingAverage: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMPTY: ProviderStats = {
  listingCount: 0,
  reviewCount: 0,
  ratingAverage: 0,
};

/** Public provider profiles (FR-007, FR-018). No contact data exists on the profile. */
@Injectable()
export class ProvidersService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: AppConfig,
  ) {}

  /** Stats over publicly visible listings only, for many providers in one query. */
  async stats(
    providerIds: readonly string[],
  ): Promise<Map<string, ProviderStats>> {
    const result = new Map<string, ProviderStats>();
    if (providerIds.length === 0) return result;
    const qb = this.dataSource
      .getRepository(Listing)
      .createQueryBuilder('listing');
    applyPublicVisibility(qb, { select: false });
    const rows: {
      providerId: string;
      listings: string;
      reviews: string;
      weighted: string | null;
    }[] = await qb
      .select('listing.providerId', 'providerId')
      .addSelect('COUNT(*)', 'listings')
      .addSelect('COALESCE(SUM(listing.reviewCount), 0)', 'reviews')
      .addSelect(
        'SUM(listing.ratingAvg * listing.reviewCount) / NULLIF(SUM(listing.reviewCount), 0)',
        'weighted',
      )
      .andWhere('listing.providerId IN (:...providerIds)', { providerIds })
      .groupBy('listing.providerId')
      .getRawMany();
    for (const row of rows) {
      result.set(row.providerId, {
        listingCount: Number(row.listings),
        reviewCount: Number(row.reviews),
        ratingAverage:
          row.weighted === null
            ? 0
            : Math.round(Number(row.weighted) * 100) / 100,
      });
    }
    return result;
  }

  /** An active provider by UUID or slug; suspended or unknown → 404 (FR-018). */
  async findActive(idOrSlug: string): Promise<ProviderProfile> {
    const provider = await this.dataSource
      .getRepository(ProviderProfile)
      .findOne({
        where: UUID.test(idOrSlug)
          ? { id: idOrSlug.toLowerCase(), status: ProviderStatus.ACTIVE }
          : { slug: idOrSlug, status: ProviderStatus.ACTIVE },
      });
    if (!provider) throw new NotFoundException('Provider not found');
    return provider;
  }

  async findPublic(idOrSlug: string): Promise<ProviderProfileDto> {
    const provider = await this.findActive(idOrSlug);
    return this.toProfile(
      provider,
      (await this.stats([provider.id])).get(provider.id),
    );
  }

  /**
   * Active providers with at least one visible listing (landing page "verified providers"),
   * most reviewed first.
   */
  async list(
    verifiedOnly: boolean,
    limit: number,
  ): Promise<ProviderProfileDto[]> {
    const qb = this.dataSource
      .getRepository(Listing)
      .createQueryBuilder('listing');
    applyPublicVisibility(qb, { select: false });
    if (verifiedOnly) qb.andWhere('provider.isVerified = true');
    const rows: { providerId: string }[] = await qb
      .select('DISTINCT listing.providerId', 'providerId')
      .getRawMany();
    const ids = rows.map((row) => row.providerId);
    if (ids.length === 0) return [];
    const [providers, stats] = await Promise.all([
      this.dataSource.getRepository(ProviderProfile).findBy({ id: In(ids) }),
      this.stats(ids),
    ]);
    return providers
      .map((provider) => this.toProfile(provider, stats.get(provider.id)))
      .sort(
        (a, b) =>
          b.reviewCount - a.reviewCount ||
          a.displayName.localeCompare(b.displayName),
      )
      .slice(0, limit);
  }

  toProfile(
    provider: ProviderProfile,
    stats: ProviderStats = EMPTY,
  ): ProviderProfileDto {
    return {
      ...toProviderSummary(provider, this.config),
      bio: provider.bio,
      city: provider.city,
      memberSince: provider.memberSince,
      responseTime: provider.responseTimeLabel,
      ...stats,
    };
  }
}
