import type { Repository, SelectQueryBuilder } from 'typeorm';
import type { Listing } from '../entities/listing.entity.js';
import { applyPublicVisibility } from '../listing-visibility.js';
import {
  applyAttributeFilters,
  type AttributeFilter,
} from './attribute-filters.js';
import {
  DEFAULT_BUCKETS,
  histogramLayout,
  toHistogram,
  type PriceBucket,
} from './facets.js';
import type {
  PriceUnitFilter,
  SearchSort,
} from './search-listings.query.dto.js';

/** Everything a search filters on, already validated and resolved (no raw user input). */
export interface SearchSpec {
  categoryId?: string;
  subcategoryId?: string;
  city?: string;
  geo?: { lat: number; lng: number; radiusKm: number };
  unit: PriceUnitFilter;
  minPrice?: number;
  maxPrice?: number;
  attributeFilters: AttributeFilter[];
  minRating?: number;
  verifiedOnly: boolean;
  availableNow: boolean;
  /** Sanitized prefix tsquery (keyword-query.ts). */
  tsQuery?: string;
}

type Excluded = 'category' | 'price';

const EARTH_RADIUS_M = 6_371_000;
const KM_PER_DEGREE_LAT = 111.32;

const UNIT_PROPERTY: Record<Exclude<PriceUnitFilter, 'any'>, string> = {
  hour: 'listing.priceHour',
  day: 'listing.priceDay',
  week: 'listing.priceWeek',
  month: 'listing.priceMonth',
};

/** SQL expression of the unit price compared and sorted on ("any" = day, hour, week, month). */
export function priceExpression(unit: PriceUnitFilter): string {
  return unit === 'any'
    ? 'COALESCE(listing.priceDay, listing.priceHour, listing.priceWeek, listing.priceMonth)'
    : UNIT_PROPERTY[unit];
}

/** Haversine distance in meters from :geoLat/:geoLng (research R5). */
const DISTANCE = `${EARTH_RADIUS_M} * 2 * ASIN(SQRT(
  POWER(SIN(RADIANS(CAST(listing.latitude AS double precision) - CAST(:geoLat AS double precision)) / 2), 2)
  + COS(RADIANS(CAST(:geoLat AS double precision))) * COS(RADIANS(CAST(listing.latitude AS double precision)))
  * POWER(SIN(RADIANS(CAST(listing.longitude AS double precision) - CAST(:geoLng AS double precision)) / 2), 2)))`;

const RANK = `ts_rank(listing.searchVector, to_tsquery('simple', :tsQuery)) + 0.3 * ts_rank(provider.searchVector, to_tsquery('simple', :tsQuery))`;

export interface SearchPage {
  listings: Listing[];
  /** Distance in meters per listing id (when a location was given). */
  distances: Map<string, number>;
}

/**
 * Builds every catalog search query from one set of filters (research R5–R7): the page, the total,
 * and the facets that ignore their own filter. All values are bound parameters; property paths are
 * fixed strings.
 */
export class ListingSearchBuilder {
  constructor(private readonly listings: Repository<Listing>) {}

  /** Visibility + all filters, optionally without the category or price filter (facets). */
  filtered(
    spec: SearchSpec,
    { select = false, exclude }: { select?: boolean; exclude?: Excluded } = {},
  ): SelectQueryBuilder<Listing> {
    const qb = this.listings.createQueryBuilder('listing');
    applyPublicVisibility(qb, { select });

    if (exclude !== 'category') {
      if (spec.categoryId)
        qb.andWhere('listing.categoryId = :categoryId', {
          categoryId: spec.categoryId,
        });
      if (spec.subcategoryId)
        qb.andWhere('listing.subcategoryId = :subcategoryId', {
          subcategoryId: spec.subcategoryId,
        });
      applyAttributeFilters(qb, spec.attributeFilters);
    }
    if (spec.city)
      qb.andWhere('LOWER(listing.city) = LOWER(:city)', { city: spec.city });
    if (spec.geo) {
      const { lat, lng, radiusKm } = spec.geo;
      const dLat = radiusKm / KM_PER_DEGREE_LAT;
      const dLng =
        radiusKm /
        (KM_PER_DEGREE_LAT * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
      qb.andWhere('listing.latitude BETWEEN :minLat AND :maxLat', {
        minLat: lat - dLat,
        maxLat: lat + dLat,
      })
        .andWhere('listing.longitude BETWEEN :minLng AND :maxLng', {
          minLng: lng - dLng,
          maxLng: lng + dLng,
        })
        .andWhere(`${DISTANCE} <= :radiusM`, {
          geoLat: lat,
          geoLng: lng,
          radiusM: radiusKm * 1000,
        });
    }
    const price = priceExpression(spec.unit);
    // A listing must offer the chosen unit even when the price range itself is excluded.
    if (spec.unit !== 'any') qb.andWhere(`${price} IS NOT NULL`);
    if (exclude !== 'price') {
      if (spec.minPrice !== undefined)
        qb.andWhere(`FLOOR(${price}) >= :minPrice`, {
          minPrice: spec.minPrice,
        });
      if (spec.maxPrice !== undefined)
        qb.andWhere(`FLOOR(${price}) <= :maxPrice`, {
          maxPrice: spec.maxPrice,
        });
    }
    if (spec.minRating !== undefined)
      qb.andWhere('listing.ratingAvg >= :minRating', {
        minRating: spec.minRating,
      });
    if (spec.verifiedOnly) qb.andWhere('provider.isVerified = true');
    if (spec.availableNow) qb.andWhere('listing.isAvailableNow = true');
    if (spec.tsQuery) {
      qb.andWhere(
        `(listing.searchVector @@ to_tsquery('simple', :tsQuery) OR provider.searchVector @@ to_tsquery('simple', :tsQuery))`,
        { tsQuery: spec.tsQuery },
      );
    }
    return qb;
  }

  /** One page of listings with category, provider and primary image, in a stable order. */
  async page(
    spec: SearchSpec,
    sort: SearchSort,
    offset: number,
    limit: number,
  ): Promise<SearchPage> {
    const qb = this.filtered(spec, { select: true }).leftJoinAndSelect(
      'listing.images',
      'image',
      'image.position = 0',
    );
    // Parenthesized: a bare property path ("listing.priceDay") would make TypeORM re-alias that
    // column instead of adding a computed one, and the entity would lose its price.
    qb.addSelect(`(${priceExpression(spec.unit)})`, 'unit_price');
    if (spec.geo) qb.addSelect(DISTANCE, 'distance');
    if (spec.tsQuery) qb.addSelect(RANK, 'rank');

    switch (sort) {
      case 'relevance':
        if (spec.tsQuery) qb.orderBy('rank', 'DESC');
        else qb.orderBy('listing.publishedAt', 'DESC');
        break;
      case 'distance':
        qb.orderBy('distance', 'ASC');
        break;
      case 'price':
        qb.orderBy('unit_price', 'ASC', 'NULLS LAST');
        break;
      case '-price':
        qb.orderBy('unit_price', 'DESC', 'NULLS LAST');
        break;
      case '-rating':
        qb.orderBy('listing.ratingAvg', 'DESC').addOrderBy(
          'listing.reviewCount',
          'DESC',
        );
        break;
      case '-publishedAt':
        qb.orderBy('listing.publishedAt', 'DESC');
        break;
    }
    // Stable tie-breaker: pages never repeat or skip items (FR-011).
    qb.addOrderBy('listing.id', 'ASC').offset(offset).limit(limit);

    const { entities, raw } = await qb.getRawAndEntities<{
      listing_id: string;
      distance?: number | string;
    }>();
    const distances = new Map<string, number>();
    if (spec.geo)
      for (const row of raw)
        distances.set(row.listing_id, Number(row.distance));
    return { listings: entities, distances };
  }

  count(spec: SearchSpec): Promise<number> {
    return this.filtered(spec).getCount();
  }

  /** Visible results per top-level category for every filter except category (FR-014). */
  async categoryCounts(
    spec: SearchSpec,
  ): Promise<{ slug: string; name: string; count: number }[]> {
    const rows: { slug: string; name: string; count: string }[] =
      await this.filtered(spec, { exclude: 'category' })
        .select('category.slug', 'slug')
        .addSelect('category.name', 'name')
        .addSelect('COUNT(*)', 'count')
        .groupBy('category.id')
        .orderBy('category.sortOrder', 'ASC')
        .getRawMany();
    return rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      count: Number(row.count),
    }));
  }

  /** Price distribution for the selected unit, every filter except price (FR-014). */
  async priceHistogram(
    spec: SearchSpec,
  ): Promise<{ min: number; max: number; buckets: PriceBucket[] }> {
    const price = `FLOOR(${priceExpression(spec.unit)})`;
    const range: { min: string | null; max: string | null } | undefined =
      await this.filtered(spec, { exclude: 'price' })
        .select(`MIN(${price})`, 'min')
        .addSelect(`MAX(${price})`, 'max')
        .getRawOne();
    if (!range || range.min === null || range.max === null)
      return { min: 0, max: 0, buckets: [] };
    const layout = histogramLayout(
      Number(range.min),
      Number(range.max),
      DEFAULT_BUCKETS,
    );
    const rows: { bucket: string; count: string }[] = await this.filtered(
      spec,
      { exclude: 'price' },
    )
      .select(
        `LEAST(FLOOR((${price} - :histMin) / :histStep), :histLast)`,
        'bucket',
      )
      .addSelect('COUNT(*)', 'count')
      .setParameters({
        histMin: layout.min,
        histStep: layout.step,
        histLast: layout.buckets - 1,
      })
      .groupBy('bucket')
      .getRawMany();
    return {
      min: layout.min,
      max: layout.max,
      buckets: toHistogram(
        rows.map((row) => ({
          bucket: Number(row.bucket),
          count: Number(row.count),
        })),
        layout,
      ),
    };
  }
}
