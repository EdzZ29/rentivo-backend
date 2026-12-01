import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { listingSlug, uuidV5 } from '../../common/text/slug.js';
import {
  validateAttributeValues,
  type AttributeDefinition,
} from '../categories/attribute-values.js';
import { CategoryAttribute } from '../categories/entities/category-attribute.entity.js';
import { Category } from '../categories/entities/category.entity.js';
import {
  FeeChargeType,
  ListingFee,
} from '../listings/entities/listing-fee.entity.js';
import { ListingImage } from '../listings/entities/listing-image.entity.js';
import { ListingPolicy } from '../listings/entities/listing-policy.entity.js';
import { Listing, ListingStatus } from '../listings/entities/listing.entity.js';
import {
  ProviderProfile,
  ProviderStatus,
  ProviderType,
} from '../providers/entities/provider-profile.entity.js';
import { DEMO_LISTINGS, type DemoListing } from './manifest/listings.js';
import { DEMO_PROVIDERS } from './manifest/providers.js';

/** Namespace for deterministic demo ids (research R12). Never reuse it for real data. */
const DEMO_NAMESPACE = '0f2b8c64-6a1e-4f3c-9d5e-7b1a2c3d4e5f';
const DAY_MS = 86_400_000;

export interface DemoCounts {
  providers: number;
  listings: number;
  published: number;
  images: number;
}

/** Loads and removes demo data (FR-020–FR-022). Every record it writes has `is_demo = true`. */
@Injectable()
export class DemoDataService {
  private readonly logger = new Logger(DemoDataService.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  static providerId(slug: string): string {
    return uuidV5(`provider:${slug}`, DEMO_NAMESPACE);
  }

  static listingId(key: string): string {
    return uuidV5(`listing:${key}`, DEMO_NAMESPACE);
  }

  /** Idempotent: upserts by deterministic id; children are replaced. One transaction. */
  async seed(now = new Date()): Promise<DemoCounts> {
    await this.dataSource.transaction(async (manager) => {
      const categories = await this.loadCategories(manager);
      this.validateManifest(categories);

      await manager
        .createQueryBuilder()
        .insert()
        .into(ProviderProfile)
        .values(
          DEMO_PROVIDERS.map((provider) => ({
            id: DemoDataService.providerId(provider.slug),
            slug: provider.slug,
            type:
              provider.type === 'BUSINESS'
                ? ProviderType.BUSINESS
                : ProviderType.INDIVIDUAL,
            displayName: provider.displayName,
            bio: provider.bio,
            city: provider.city,
            avatarPath: null,
            isVerified: provider.verified,
            status:
              provider.status === 'SUSPENDED'
                ? ProviderStatus.SUSPENDED
                : ProviderStatus.ACTIVE,
            memberSince: provider.memberSince,
            responseTimeLabel: provider.responseTime,
            isDemo: true,
          })),
        )
        .orUpdate(
          [
            'slug',
            'type',
            'display_name',
            'bio',
            'city',
            'avatar_path',
            'is_verified',
            'status',
            'member_since',
            'response_time_label',
            'is_demo',
            'updated_at',
          ],
          ['id'],
        )
        .execute();

      const listingRows = DEMO_LISTINGS.map((listing) =>
        this.toListingRow(listing, categories, now),
      );
      await manager
        .createQueryBuilder()
        .insert()
        .into(Listing)
        .values(listingRows)
        .orUpdate(
          [
            'provider_id',
            'category_id',
            'subcategory_id',
            'slug',
            'title',
            'description',
            'attributes',
            'price_hour',
            'price_day',
            'price_week',
            'price_month',
            'currency',
            'deposit_amount',
            'min_duration_hours',
            'max_duration_hours',
            'city',
            'area',
            'latitude',
            'longitude',
            'status',
            'is_featured',
            'units_available',
            'is_available_now',
            'rating_avg',
            'review_count',
            'published_at',
            'is_demo',
            'deleted_at',
            'updated_at',
          ],
          ['id'],
        )
        .execute();

      const ids = listingRows.map((row) => row.id);
      await manager.delete(
        ListingImage,
        ids.map((listingId) => ({ listingId })),
      );
      await manager.delete(
        ListingFee,
        ids.map((listingId) => ({ listingId })),
      );
      await manager.delete(
        ListingPolicy,
        ids.map((listingId) => ({ listingId })),
      );

      await manager.insert(
        ListingImage,
        DEMO_LISTINGS.map((listing) => ({
          listingId: DemoDataService.listingId(listing.key),
          path: listing.image.path,
          altText: listing.imageAlt,
          width: listing.image.width,
          height: listing.image.height,
          position: 0,
        })),
      );
      const fees = DEMO_LISTINGS.flatMap((listing) =>
        (listing.fees ?? []).map((fee, index) => ({
          listingId: DemoDataService.listingId(listing.key),
          name: fee.name,
          amount: fee.amount,
          chargeType:
            fee.chargeType === 'PER_UNIT'
              ? FeeChargeType.PER_UNIT
              : FeeChargeType.ONE_TIME,
          sortOrder: index,
        })),
      );
      if (fees.length > 0) await manager.insert(ListingFee, fees);
      await manager.insert(
        ListingPolicy,
        DEMO_LISTINGS.flatMap((listing) =>
          listing.policies.map((text, position) => ({
            listingId: DemoDataService.listingId(listing.key),
            text,
            position,
          })),
        ),
      );
    });
    const counts = await this.counts();
    this.logger.log({ message: 'demo data loaded', ...counts });
    return counts;
  }

  /** Removes demo records only (listings first: providers are referenced with RESTRICT). */
  async reset(): Promise<DemoCounts> {
    await this.dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .delete()
        .from(Listing)
        .where('is_demo = true')
        .execute();
      await manager
        .createQueryBuilder()
        .delete()
        .from(ProviderProfile)
        .where('is_demo = true')
        .execute();
    });
    const counts = await this.counts();
    this.logger.log({ message: 'demo data removed', ...counts });
    return counts;
  }

  async counts(): Promise<DemoCounts> {
    const [row]: {
      providers: number;
      listings: number;
      published: number;
      images: number;
    }[] = await this.dataSource.query(`
      SELECT
        (SELECT count(*)::int FROM provider_profiles WHERE is_demo) AS providers,
        (SELECT count(*)::int FROM listings WHERE is_demo) AS listings,
        (SELECT count(*)::int FROM listings WHERE is_demo AND status = 'PUBLISHED') AS published,
        (SELECT count(*)::int FROM listing_images i JOIN listings l ON l.id = i.listing_id WHERE l.is_demo) AS images
    `);
    return row;
  }

  // --- helpers --------------------------------------------------------------------------------

  private async loadCategories(manager: EntityManager) {
    const categories = await manager.find(Category);
    const attributes = await manager.find(CategoryAttribute);
    const bySlug = new Map(
      categories.map((category) => [category.slug, category]),
    );
    const definitionsFor = (
      categoryId: string,
      subcategoryId?: string | null,
    ): AttributeDefinition[] =>
      attributes.filter(
        (attribute) =>
          attribute.categoryId === categoryId ||
          attribute.categoryId === subcategoryId,
      );
    return { bySlug, definitionsFor };
  }

  /** Fails loudly before writing anything if the manifest does not match the platform data. */
  private validateManifest({
    bySlug,
    definitionsFor,
  }: Awaited<ReturnType<DemoDataService['loadCategories']>>): void {
    const providers = new Set(DEMO_PROVIDERS.map((provider) => provider.slug));
    const problems: string[] = [];
    for (const listing of DEMO_LISTINGS) {
      const category = bySlug.get(listing.category);
      const subcategory = listing.subcategory
        ? bySlug.get(listing.subcategory)
        : null;
      if (!providers.has(listing.provider))
        problems.push(`${listing.key}: unknown provider ${listing.provider}`);
      if (!category || category.parentId !== null) {
        problems.push(
          `${listing.key}: unknown top-level category ${listing.category}`,
        );
        continue;
      }
      if (
        listing.subcategory &&
        (!subcategory || subcategory.parentId !== category.id)
      ) {
        problems.push(
          `${listing.key}: ${listing.subcategory} is not a subcategory of ${listing.category}`,
        );
      }
      for (const problem of validateAttributeValues(
        listing.attributes,
        definitionsFor(category.id, subcategory?.id),
      )) {
        problems.push(`${listing.key}: ${problem}`);
      }
    }
    if (problems.length > 0)
      throw new Error(
        `Demo manifest is invalid:\n  - ${problems.join('\n  - ')}`,
      );
  }

  private toListingRow(
    listing: DemoListing,
    { bySlug }: Awaited<ReturnType<DemoDataService['loadCategories']>>,
    now: Date,
  ) {
    const status =
      listing.status === 'DRAFT'
        ? ListingStatus.DRAFT
        : listing.status === 'ARCHIVED'
          ? ListingStatus.ARCHIVED
          : ListingStatus.PUBLISHED;
    return {
      id: DemoDataService.listingId(listing.key),
      providerId: DemoDataService.providerId(listing.provider),
      categoryId: bySlug.get(listing.category)!.id,
      subcategoryId: listing.subcategory
        ? bySlug.get(listing.subcategory)!.id
        : null,
      slug: listingSlug(listing.title, `demo:${listing.key}`),
      title: listing.title,
      description: listing.description,
      attributes: listing.attributes,
      priceHour: listing.prices.hour ?? null,
      priceDay: listing.prices.day ?? null,
      priceWeek: listing.prices.week ?? null,
      priceMonth: listing.prices.month ?? null,
      currency: 'PHP',
      depositAmount: listing.deposit ?? null,
      minDurationHours: listing.minHours ?? null,
      maxDurationHours: listing.maxHours ?? null,
      city: listing.city,
      area: listing.area,
      latitude: listing.latitude,
      longitude: listing.longitude,
      status,
      isFeatured: listing.featured ?? false,
      unitsAvailable: listing.units ?? 1,
      isAvailableNow: listing.availableNow ?? true,
      ratingAvg: listing.rating,
      reviewCount: listing.reviews,
      publishedAt:
        status === ListingStatus.DRAFT
          ? null
          : new Date(now.getTime() - listing.publishedDaysAgo * DAY_MS),
      isDemo: true,
      deletedAt: null,
    };
  }
}
