import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository, SelectQueryBuilder } from 'typeorm';
import { ValidationProblemException } from '../../common/errors/validation-problem.exception.js';
import type { Page } from '../../common/pagination/page.dto.js';
import type { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import {
  buildPage,
  parseSort,
  toSkipTake,
} from '../../common/pagination/pagination.js';
import { AppConfig } from '../../config/app-config.js';
import { CategoriesService } from '../categories/categories.service.js';
import type { Category } from '../categories/entities/category.entity.js';
import { ProvidersService } from '../providers/providers.service.js';
import type {
  ListingCardDto,
  ListingDetailDto,
  SearchListingsResponseDto,
} from './dto/listing.dto.js';
import { ListingFee } from './entities/listing-fee.entity.js';
import { ListingImage } from './entities/listing-image.entity.js';
import { ListingPolicy } from './entities/listing-policy.entity.js';
import { Listing } from './entities/listing.entity.js';
import { toListingCard, type CardDefinition } from './listing-card.mapper.js';
import { toListingDetail } from './listing-detail.mapper.js';
import { applyPublicVisibility } from './listing-visibility.js';
import { parseAttributeFilters } from './search/attribute-filters.js';
import { toPrefixTsQuery } from './search/keyword-query.js';
import {
  ListingSearchBuilder,
  type SearchSpec,
} from './search/listing-search.builder.js';
import {
  searchCombinationErrors,
  type PriceUnitFilter,
  type SearchListingsQueryDto,
  type SearchSort,
} from './search/search-listings.query.dto.js';

const DEFAULT_RADIUS_KM = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public catalog reads: search, detail, similar (FR-010–FR-016). */
@Injectable()
export class ListingsService {
  private readonly search_: ListingSearchBuilder;

  constructor(
    @InjectRepository(Listing) private readonly listings: Repository<Listing>,
    private readonly categories: CategoriesService,
    private readonly providers: ProvidersService,
    private readonly config: AppConfig,
  ) {
    this.search_ = new ListingSearchBuilder(listings);
  }

  async search(
    query: SearchListingsQueryDto,
  ): Promise<SearchListingsResponseDto> {
    const combination = searchCombinationErrors(query);
    if (combination.length > 0)
      throw new ValidationProblemException(combination);

    const { category, subcategory } = await this.resolveCategories(
      query.category,
      query.subcategory,
    );
    const definitions = category
      ? await this.categories.definitionsFor(category.id, subcategory?.id)
      : null;
    const spec: SearchSpec = {
      categoryId: category?.id,
      subcategoryId: subcategory?.id,
      city: query.city?.trim() || undefined,
      geo:
        query.lat !== undefined && query.lng !== undefined
          ? {
              lat: query.lat,
              lng: query.lng,
              radiusKm: query.radiusKm ?? DEFAULT_RADIUS_KM,
            }
          : undefined,
      unit: query.unit,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      attributeFilters: parseAttributeFilters(query.attr, definitions),
      minRating: query.minRating,
      verifiedOnly: query.verifiedOnly,
      availableNow: query.availableNow,
      tsQuery: query.q ? (toPrefixTsQuery(query.q) ?? undefined) : undefined,
    };
    const sort: SearchSort =
      query.sort ??
      (spec.tsQuery ? 'relevance' : spec.geo ? 'distance' : '-publishedAt');
    const { skip, take } = toSkipTake(query);

    const [page, total, categoryCounts, price] = await Promise.all([
      this.search_.page(spec, sort, skip, take),
      this.search_.count(spec),
      this.search_.categoryCounts(spec),
      this.search_.priceHistogram(spec),
    ]);
    const cards = await this.toCards(page.listings, query.unit, page.distances);
    return {
      ...buildPage(cards, total, query),
      facets: {
        categories: categoryCounts,
        price: {
          unit:
            query.unit === 'any'
              ? 'DAY'
              : (query.unit.toUpperCase() as 'HOUR' | 'DAY' | 'WEEK' | 'MONTH'),
          ...price,
        },
      },
    };
  }

  /** Full public detail by id or slug (FR-015); hidden or unknown → 404. */
  async findPublic(idOrSlug: string): Promise<ListingDetailDto> {
    const listing = await this.findVisible(idOrSlug, true);
    const [images, fees, policies, stats, definitions] = await Promise.all([
      this.listings.manager.find(ListingImage, {
        where: { listingId: listing.id },
      }),
      this.listings.manager.find(ListingFee, {
        where: { listingId: listing.id },
      }),
      this.listings.manager.find(ListingPolicy, {
        where: { listingId: listing.id },
      }),
      this.providers.stats([listing.providerId]),
      this.categories.definitionsFor(listing.categoryId, listing.subcategoryId),
    ]);
    return toListingDetail(listing, {
      images,
      fees,
      policies,
      provider: this.providers.toProfile(
        listing.provider!,
        stats.get(listing.providerId),
      ),
      definitions,
      config: this.config,
    });
  }

  /** Same category, same subcategory first, then closest daily price (FR-016, research R15). */
  async similar(idOrSlug: string, limit: number): Promise<ListingCardDto[]> {
    const listing = await this.findVisible(idOrSlug, false);
    const qb = this.listings.createQueryBuilder('listing');
    applyPublicVisibility(qb)
      .leftJoinAndSelect('listing.images', 'image', 'image.position = 0')
      .andWhere('listing.categoryId = :categoryId', {
        categoryId: listing.categoryId,
      })
      .andWhere('listing.id <> :excludedId', { excludedId: listing.id })
      .addSelect(
        '(CASE WHEN listing.subcategoryId = :subcategoryId THEN 0 ELSE 1 END)',
        'same_sub',
      )
      .addSelect(
        '(ABS(COALESCE(listing.priceDay, 0) - CAST(:priceDay AS numeric)))',
        'price_gap',
      )
      .setParameters({
        subcategoryId:
          listing.subcategoryId ?? '00000000-0000-0000-0000-000000000000',
        priceDay: listing.priceDay ?? '0',
      })
      .orderBy('same_sub', 'ASC')
      .addOrderBy('price_gap', 'ASC')
      .addOrderBy('listing.ratingAvg', 'DESC')
      .addOrderBy('listing.id', 'ASC')
      .limit(limit);
    return this.toCards(await qb.getMany(), 'any');
  }

  /** A provider's visible listings, newest first by default (FR-018); unknown/suspended → 404. */
  async byProvider(
    idOrSlug: string,
    query: PaginationQueryDto,
  ): Promise<Page<ListingCardDto>> {
    const provider = await this.providers.findActive(idOrSlug);
    const order = parseSort(query.sort, ['publishedAt', 'rating'] as const, {
      publishedAt: 'DESC',
    });
    const { skip, take } = toSkipTake(query);
    const qb = this.listings.createQueryBuilder('listing');
    applyPublicVisibility(qb)
      .leftJoinAndSelect('listing.images', 'image', 'image.position = 0')
      .andWhere('listing.providerId = :providerId', {
        providerId: provider.id,
      });
    const total = await qb.clone().getCount();
    if (order.rating)
      qb.orderBy('listing.ratingAvg', order.rating).addOrderBy(
        'listing.reviewCount',
        order.rating,
      );
    else qb.orderBy('listing.publishedAt', order.publishedAt ?? 'DESC');
    const listings = await qb
      .addOrderBy('listing.id', 'ASC')
      .offset(skip)
      .limit(take)
      .getMany();
    return buildPage(await this.toCards(listings, 'any'), total, query);
  }

  // --- Landing page discovery (FR-017) -----------------------------------------------------

  featured(limit: number): Promise<ListingCardDto[]> {
    return this.discover(limit, (qb) =>
      qb
        .andWhere('listing.isFeatured = true')
        .orderBy('listing.publishedAt', 'DESC')
        .addOrderBy('listing.id', 'ASC'),
    );
  }

  /** Available listings by a review-weighted (Bayesian) rating, so one 5.0 review can't dominate. */
  recommended(limit: number): Promise<ListingCardDto[]> {
    return this.discover(limit, (qb) =>
      qb
        .andWhere('listing.isAvailableNow = true')
        .addSelect(
          '((listing.reviewCount * listing.ratingAvg + 10 * 4.0) / (listing.reviewCount + 10))',
          'score',
        )
        .orderBy('score', 'DESC')
        .addOrderBy('listing.id', 'ASC'),
    );
  }

  recent(limit: number): Promise<ListingCardDto[]> {
    return this.discover(limit, (qb) =>
      qb.orderBy('listing.publishedAt', 'DESC').addOrderBy('listing.id', 'ASC'),
    );
  }

  /** Cities with publicly visible listings, most listings first. */
  async popularLocations(
    limit: number,
  ): Promise<{ city: string; listingCount: number }[]> {
    const qb = this.listings.createQueryBuilder('listing');
    applyPublicVisibility(qb, { select: false });
    const rows: { city: string; count: string }[] = await qb
      .select('listing.city', 'city')
      .addSelect('COUNT(*)', 'count')
      .groupBy('listing.city')
      .orderBy('count', 'DESC')
      .addOrderBy('listing.city', 'ASC')
      .limit(limit)
      .getRawMany();
    return rows.map((row) => ({
      city: row.city,
      listingCount: Number(row.count),
    }));
  }

  private async discover(
    limit: number,
    shape: (qb: SelectQueryBuilder<Listing>) => SelectQueryBuilder<Listing>,
  ): Promise<ListingCardDto[]> {
    const qb = this.listings.createQueryBuilder('listing');
    applyPublicVisibility(qb).leftJoinAndSelect(
      'listing.images',
      'image',
      'image.position = 0',
    );
    return this.toCards(await shape(qb).limit(limit).getMany(), 'any');
  }

  /** A publicly visible listing by UUID or slug, with category, subcategory and provider. */
  private async findVisible(
    idOrSlug: string,
    withSubcategory: boolean,
  ): Promise<Listing> {
    const qb = this.listings.createQueryBuilder('listing');
    applyPublicVisibility(qb);
    if (withSubcategory)
      qb.leftJoinAndSelect('listing.subcategory', 'subcategory');
    qb.andWhere(
      UUID.test(idOrSlug) ? 'listing.id = :key' : 'listing.slug = :key',
      { key: idOrSlug.toLowerCase() },
    );
    const listing = await qb.getOne();
    if (!listing) throw new NotFoundException('Listing not found');
    return listing;
  }

  /** Maps loaded listings (category, provider, images) to cards with their attribute definitions. */
  async toCards(
    listings: Listing[],
    unit: PriceUnitFilter,
    distances?: Map<string, number>,
  ): Promise<ListingCardDto[]> {
    const byCategory = await this.categories.definitionsByCategory();
    const definitionsOf = (listing: Listing): CardDefinition[] => [
      ...(byCategory.get(listing.categoryId) ?? []),
      ...(listing.subcategoryId
        ? (byCategory.get(listing.subcategoryId) ?? [])
        : []),
    ];
    return listings.map((listing) =>
      toListingCard(listing, {
        unit,
        distanceMeters: distances?.get(listing.id) ?? null,
        definitions: definitionsOf(listing),
        config: this.config,
      }),
    );
  }

  /** Category slugs → active categories; unknown slugs or a foreign subcategory are a 422. */
  private async resolveCategories(
    categorySlug?: string,
    subcategorySlug?: string,
  ): Promise<{ category?: Category; subcategory?: Category }> {
    if (!categorySlug) return {};
    const { categories } = await this.categories.load();
    const category = categories.find(
      (c) => c.slug === categorySlug && c.isActive && c.parentId === null,
    );
    if (!category) {
      throw new ValidationProblemException([
        {
          field: 'category',
          code: 'INVALID_VALUE',
          message: `Unknown category ${categorySlug}`,
        },
      ]);
    }
    if (!subcategorySlug) return { category };
    const subcategory = categories.find(
      (c) =>
        c.slug === subcategorySlug && c.isActive && c.parentId === category.id,
    );
    if (!subcategory) {
      throw new ValidationProblemException([
        {
          field: 'subcategory',
          code: 'INVALID_VALUE',
          message: `${subcategorySlug} is not a subcategory of ${categorySlug}`,
        },
      ]);
    }
    return { category, subcategory };
  }
}
