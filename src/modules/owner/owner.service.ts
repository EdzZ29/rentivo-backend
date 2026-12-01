import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { type DataSource, type EntityManager, In } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import { ValidationProblemException } from '../../common/errors/validation-problem.exception.js';
import type { FieldError } from '../../common/errors/problem-details.js';
import { Money } from '../../common/money/money.js';
import { listingSlug, toKebab } from '../../common/text/slug.js';
import { PlatformRole } from '../auth/entities/user-role.entity.js';
import {
  PartnerSubscription,
  PartnerSubscriptionStatus,
} from '../subscriptions/entities/partner-subscription.entity.js';
import type { User } from '../auth/entities/user.entity.js';
import { validateAttributeValues } from '../categories/attribute-values.js';
import { CategoriesService } from '../categories/categories.service.js';
import type { Category } from '../categories/entities/category.entity.js';
import { ListingFee } from '../listings/entities/listing-fee.entity.js';
import { ListingPolicy } from '../listings/entities/listing-policy.entity.js';
import { Listing, ListingStatus } from '../listings/entities/listing.entity.js';
import {
  ProviderProfile,
  ProviderStatus,
} from '../providers/entities/provider-profile.entity.js';
import type {
  OwnerListingDto,
  OwnerListingInputDto,
} from './dto/owner-listing.dto.js';
import type {
  OwnerProfileDto,
  UpsertOwnerProfileDto,
} from './dto/owner-profile.dto.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Owners edit listings until Rentivo publishes them; then changes go through support. */
const EDITABLE = new Set([ListingStatus.DRAFT, ListingStatus.PENDING_REVIEW]);
const PRICE_UNITS = ['hour', 'day', 'week', 'month'] as const;

const money = (amount: string | null, currency: string) =>
  amount === null ? null : Money.of(amount, currency).toJSON();
/** "1500" → "1500.00" (input already matches the amount pattern). */
const normalize = (amount: string) => Money.of(amount).toString();
const today = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

export function toOwnerProfileDto(profile: ProviderProfile): OwnerProfileDto {
  return {
    id: profile.id,
    slug: profile.slug,
    type: profile.type,
    displayName: profile.displayName,
    city: profile.city,
    bio: profile.bio,
    verified: profile.isVerified,
    memberSince: profile.memberSince,
  };
}

/**
 * The owner side of the catalog: an owner (PROVIDER) sets up their public profile, then creates
 * and edits their own listings — details, pricing and rental rules. New listings are drafts or
 * wait for Rentivo's review (PENDING_REVIEW); owners never publish directly.
 */
@Injectable()
export class OwnerService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly categories: CategoriesService,
  ) {}

  // --- Profile ---------------------------------------------------------------------------------

  async getProfile(user: User): Promise<OwnerProfileDto> {
    return toOwnerProfileDto(await this.requireProfile(user));
  }

  /** Creates the owner's profile on first save; later saves update it (the slug never changes). */
  async upsertProfile(
    user: User,
    input: UpsertOwnerProfileDto,
  ): Promise<{ profile: OwnerProfileDto; created: boolean }> {
    assertOwner(user);
    const repo = this.dataSource.getRepository(ProviderProfile);
    const existing = await repo.findOneBy({ userId: user.id });
    if (existing) {
      assertActive(existing);
      existing.type = input.type;
      existing.displayName = input.displayName;
      existing.city = input.city;
      existing.bio = input.bio ? input.bio : null;
      return {
        profile: toOwnerProfileDto(await repo.save(existing)),
        created: false,
      };
    }
    const profile = repo.create({
      userId: user.id,
      slug: `${toKebab(input.displayName, 80)}-${randomBytes(3).toString('hex')}`,
      type: input.type,
      displayName: input.displayName,
      city: input.city,
      bio: input.bio ? input.bio : null,
      memberSince: today(),
    });
    return {
      profile: toOwnerProfileDto(await repo.save(profile)),
      created: true,
    };
  }

  // --- Listings --------------------------------------------------------------------------------

  async listListings(user: User): Promise<OwnerListingDto[]> {
    const profile = await this.findProfile(user);
    if (!profile) return [];
    const listings = await this.dataSource.getRepository(Listing).find({
      where: { providerId: profile.id },
      order: { updatedAt: 'DESC' },
    });
    return this.toDtos(listings);
  }

  async getListing(user: User, id: string): Promise<OwnerListingDto> {
    const listing = await this.findOwnListing(user, id);
    return (await this.toDtos([listing]))[0];
  }

  async createListing(
    user: User,
    input: OwnerListingInputDto,
  ): Promise<OwnerListingDto> {
    const profile = await this.requireProfile(user);
    assertActive(profile);
    await this.requirePartnerPlan(user);
    const fields = await this.resolveFields(input);
    const id = await this.dataSource.transaction(async (manager) => {
      const listing = await manager.save(
        manager.create(Listing, {
          ...fields,
          providerId: profile.id,
          slug: listingSlug(input.title),
          currency: 'PHP',
        }),
      );
      await replaceChildren(manager, listing.id, input);
      return listing.id;
    });
    return this.getListing(user, id);
  }

  async updateListing(
    user: User,
    id: string,
    input: OwnerListingInputDto,
  ): Promise<OwnerListingDto> {
    const listing = await this.findOwnListing(user, id);
    if (!EDITABLE.has(listing.status)) {
      throw new AppException(
        409,
        'LISTING_NOT_EDITABLE',
        'This listing is published or archived. Contact Rentivo support to change it.',
      );
    }
    const fields = await this.resolveFields(input);
    await this.dataSource.transaction(async (manager) => {
      // The slug stays the same so links keep working.
      await manager.update(Listing, listing.id, fields);
      await replaceChildren(manager, listing.id, input);
    });
    return this.getListing(user, id);
  }

  /** Deletes a listing that was never published (draft or waiting for review). */
  async deleteListing(user: User, id: string): Promise<void> {
    const listing = await this.findOwnListing(user, id);
    if (!EDITABLE.has(listing.status)) {
      throw new AppException(
        409,
        'LISTING_NOT_EDITABLE',
        'Published listings can’t be deleted here. Contact Rentivo support.',
      );
    }
    await this.dataSource.getRepository(Listing).softDelete(listing.id);
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private async findProfile(user: User): Promise<ProviderProfile | null> {
    assertOwner(user);
    return this.dataSource
      .getRepository(ProviderProfile)
      .findOneBy({ userId: user.id });
  }

  /** Listings come after the partner form: the owner must be on a (not cancelled) partner plan. */
  private async requirePartnerPlan(user: User): Promise<void> {
    const subscription = await this.dataSource
      .getRepository(PartnerSubscription)
      .findOneBy({ userId: user.id });
    if (
      !subscription ||
      subscription.status === PartnerSubscriptionStatus.CANCELLED
    ) {
      throw new AppException(
        409,
        'PARTNER_PLAN_REQUIRED',
        'Complete the partner setup (plan and terms) before adding listings.',
      );
    }
  }

  private async requireProfile(user: User): Promise<ProviderProfile> {
    const profile = await this.findProfile(user);
    if (!profile) {
      throw new AppException(
        404,
        'OWNER_PROFILE_NOT_FOUND',
        'Set up your owner profile first.',
      );
    }
    return profile;
  }

  private async findOwnListing(user: User, id: string): Promise<Listing> {
    const profile = await this.findProfile(user);
    const listing =
      profile && UUID.test(id)
        ? await this.dataSource
            .getRepository(Listing)
            .findOneBy({ id: id.toLowerCase(), providerId: profile.id })
        : null;
    // Someone else's listing is "not found" too, so ids can't be probed.
    if (!listing)
      throw new AppException(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    return listing;
  }

  /** Checks the input against the catalog and business rules; returns the listing columns. */
  private async resolveFields(input: OwnerListingInputDto) {
    const errors: FieldError[] = [];
    const { categories } = await this.categories.load();
    const category = categories.find(
      (item) =>
        item.slug === input.categorySlug &&
        item.parentId === null &&
        item.isActive,
    );
    if (!category) {
      errors.push({
        field: 'categorySlug',
        code: 'UNKNOWN_CATEGORY',
        message: 'Choose one of Rentivo’s categories.',
      });
    }

    let subcategory: Category | undefined;
    if (category && input.subcategorySlug) {
      subcategory = categories.find(
        (item) =>
          item.slug === input.subcategorySlug &&
          item.parentId === category.id &&
          item.isActive,
      );
      if (!subcategory) {
        errors.push({
          field: 'subcategorySlug',
          code: 'UNKNOWN_SUBCATEGORY',
          message: 'Choose a type that belongs to the category.',
        });
      }
    }

    if (category) {
      const definitions = await this.categories.definitionsFor(
        category.id,
        subcategory?.id,
      );
      for (const problem of validateAttributeValues(
        input.attributes,
        definitions,
      )) {
        const key = problem.slice(0, problem.indexOf(':'));
        errors.push({
          field: `attributes.${key}`,
          code: 'INVALID_VALUE',
          message: problem,
        });
      }
    }

    const prices = Object.fromEntries(
      PRICE_UNITS.map((unit) => {
        const value = input.prices[unit];
        return [unit, value === undefined ? null : normalize(value)];
      }),
    ) as Record<(typeof PRICE_UNITS)[number], string | null>;
    for (const unit of PRICE_UNITS) {
      if (prices[unit] !== null && Money.of(prices[unit]).isZero()) {
        errors.push({
          field: `prices.${unit}`,
          code: 'OUT_OF_RANGE',
          message: 'A price must be more than zero. Leave it empty instead.',
        });
      }
    }
    if (PRICE_UNITS.every((unit) => prices[unit] === null)) {
      errors.push({
        field: 'prices',
        code: 'REQUIRED',
        message: 'Set at least one price (per hour, day, week or month).',
      });
    }

    const min = input.minDurationHours ?? null;
    const max = input.maxDurationHours ?? null;
    if (min !== null && max !== null && max < min) {
      errors.push({
        field: 'maxDurationHours',
        code: 'OUT_OF_RANGE',
        message: 'The longest rental can’t be shorter than the shortest.',
      });
    }

    if (errors.length > 0 || !category)
      throw new ValidationProblemException(errors);

    return {
      categoryId: category.id,
      subcategoryId: subcategory?.id ?? null,
      title: input.title,
      description: input.description,
      attributes: input.attributes,
      priceHour: prices.hour,
      priceDay: prices.day,
      priceWeek: prices.week,
      priceMonth: prices.month,
      depositAmount:
        input.deposit === undefined || input.deposit === null
          ? null
          : normalize(input.deposit),
      minDurationHours: min,
      maxDurationHours: max,
      unitsAvailable: input.unitsAvailable,
      city: input.city,
      area: input.area,
      latitude: Number(input.latitude.toFixed(6)),
      longitude: Number(input.longitude.toFixed(6)),
      status: input.submitForReview
        ? ListingStatus.PENDING_REVIEW
        : ListingStatus.DRAFT,
    };
  }

  private async toDtos(listings: Listing[]): Promise<OwnerListingDto[]> {
    if (listings.length === 0) return [];
    const ids = listings.map((listing) => listing.id);
    const [{ categories }, fees, policies] = await Promise.all([
      this.categories.load(),
      this.dataSource
        .getRepository(ListingFee)
        .find({ where: { listingId: In(ids) }, order: { sortOrder: 'ASC' } }),
      this.dataSource
        .getRepository(ListingPolicy)
        .find({ where: { listingId: In(ids) }, order: { position: 'ASC' } }),
    ]);
    const ref = (categoryId: string | null) => {
      const category = categories.find((item) => item.id === categoryId);
      return category ? { slug: category.slug, name: category.name } : null;
    };
    return listings.map((listing) => ({
      id: listing.id,
      slug: listing.slug,
      status: listing.status,
      editable: EDITABLE.has(listing.status),
      title: listing.title,
      description: listing.description,
      category: ref(listing.categoryId) ?? { slug: '', name: '' },
      subcategory: ref(listing.subcategoryId),
      attributes: listing.attributes,
      prices: {
        hour: money(listing.priceHour, listing.currency),
        day: money(listing.priceDay, listing.currency),
        week: money(listing.priceWeek, listing.currency),
        month: money(listing.priceMonth, listing.currency),
      },
      deposit: money(listing.depositAmount, listing.currency),
      fees: fees
        .filter((fee) => fee.listingId === listing.id)
        .map((fee) => ({
          name: fee.name,
          amount: Money.of(fee.amount, listing.currency).toJSON(),
          chargeType: fee.chargeType,
        })),
      minDurationHours: listing.minDurationHours,
      maxDurationHours: listing.maxDurationHours,
      unitsAvailable: listing.unitsAvailable,
      city: listing.city,
      area: listing.area,
      latitude: listing.latitude,
      longitude: listing.longitude,
      policies: policies
        .filter((policy) => policy.listingId === listing.id)
        .map((policy) => policy.text),
      createdAt: listing.createdAt.toISOString(),
      updatedAt: listing.updatedAt.toISOString(),
      publishedAt: listing.publishedAt?.toISOString() ?? null,
    }));
  }
}

/** Owner endpoints need the PROVIDER role (every account holds CUSTOMER). */
function assertOwner(user: User): void {
  if (!user.roles?.some((role) => role.role === PlatformRole.PROVIDER)) {
    throw new AppException(
      403,
      'OWNER_ROLE_REQUIRED',
      'Only owner accounts can manage listings. Sign up as an owner first.',
    );
  }
}

function assertActive(profile: ProviderProfile): void {
  if (profile.status !== ProviderStatus.ACTIVE) {
    throw new AppException(
      403,
      'OWNER_SUSPENDED',
      'Your owner profile is suspended. Contact Rentivo support.',
    );
  }
}

/** Replaces a listing's fees and rental rules with the submitted ones, in order. */
async function replaceChildren(
  manager: EntityManager,
  listingId: string,
  input: OwnerListingInputDto,
): Promise<void> {
  await manager.delete(ListingFee, { listingId });
  await manager.delete(ListingPolicy, { listingId });
  if (input.fees.length > 0) {
    await manager.insert(
      ListingFee,
      input.fees.map((fee, index) => ({
        listingId,
        name: fee.name,
        amount: normalize(fee.amount),
        chargeType: fee.chargeType,
        sortOrder: index,
      })),
    );
  }
  const policies = input.policies.filter((text) => text.length > 0);
  if (policies.length > 0) {
    await manager.insert(
      ListingPolicy,
      policies.map((text, index) => ({ listingId, text, position: index })),
    );
  }
}
