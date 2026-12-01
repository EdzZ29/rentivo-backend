import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { Listing } from '../listings/entities/listing.entity.js';
import { applyPublicVisibility } from '../listings/listing-visibility.js';
import type {
  BookingFieldDto,
  CategoryAttributeDto,
  CategoryDto,
} from './dto/category.dto.js';
import { CategoryBookingField } from './entities/category-booking-field.entity.js';
import { CategoryAttribute } from './entities/category-attribute.entity.js';
import { Category } from './entities/category.entity.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CACHE_MS = 60_000;

interface Snapshot {
  loadedAt: number;
  categories: Category[];
  attributes: CategoryAttribute[];
  bookingFields: CategoryBookingField[];
}

/**
 * Read side of the data-driven categories (FR-001–FR-004). Categories and attribute definitions
 * are small platform data, cached in memory for 60 s; listing counts are always live.
 */
@Injectable()
export class CategoriesService {
  private snapshot: Snapshot | null = null;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** All categories (active or not) and attribute definitions, cached briefly. */
  async load(): Promise<Snapshot> {
    if (this.snapshot && Date.now() - this.snapshot.loadedAt < CACHE_MS)
      return this.snapshot;
    const [categories, attributes, bookingFields] = await Promise.all([
      this.dataSource
        .getRepository(Category)
        .find({ order: { sortOrder: 'ASC', name: 'ASC' } }),
      this.dataSource
        .getRepository(CategoryAttribute)
        .find({ order: { sortOrder: 'ASC' } }),
      this.dataSource
        .getRepository(CategoryBookingField)
        .find({ order: { sortOrder: 'ASC', key: 'ASC' } }),
    ]);
    this.snapshot = {
      loadedAt: Date.now(),
      categories,
      attributes,
      bookingFields,
    };
    return this.snapshot;
  }

  /** Forget the cache (tests and future admin edits). */
  invalidate(): void {
    this.snapshot = null;
  }

  /** Active top-level category by slug, or undefined. */
  async findActiveBySlug(slug: string): Promise<Category | undefined> {
    const { categories } = await this.load();
    return categories.find(
      (category) => category.slug === slug && category.isActive,
    );
  }

  /** Attribute definitions of a category plus those of a subcategory (inherited, FR-002). */
  async definitionsFor(
    categoryId: string,
    subcategoryId?: string | null,
  ): Promise<CategoryAttribute[]> {
    const { attributes } = await this.load();
    return attributes.filter(
      (attribute) =>
        attribute.categoryId === categoryId ||
        (subcategoryId && attribute.categoryId === subcategoryId),
    );
  }

  /** What a renter answers when booking in this (top-level) category, in form order. */
  async bookingFieldsFor(categoryId: string): Promise<CategoryBookingField[]> {
    const { bookingFields } = await this.load();
    return bookingFields.filter((field) => field.categoryId === categoryId);
  }

  /** Map categoryId → definitions, for mapping many listings at once. */
  async definitionsByCategory(): Promise<Map<string, CategoryAttribute[]>> {
    const { attributes } = await this.load();
    const map = new Map<string, CategoryAttribute[]>();
    for (const attribute of attributes) {
      map.set(attribute.categoryId, [
        ...(map.get(attribute.categoryId) ?? []),
        attribute,
      ]);
    }
    return map;
  }

  async list(
    sort: 'order' | 'popular',
    limit?: number,
  ): Promise<CategoryDto[]> {
    const tree = await this.tree();
    const sorted =
      sort === 'popular'
        ? [...tree].sort((a, b) => b.listingCount - a.listingCount)
        : tree;
    return limit ? sorted.slice(0, limit) : sorted;
  }

  async findOne(idOrSlug: string): Promise<CategoryDto> {
    const match = (await this.tree()).find((category) =>
      UUID.test(idOrSlug)
        ? category.id === idOrSlug.toLowerCase()
        : category.slug === idOrSlug,
    );
    if (!match) throw new NotFoundException('Category not found');
    return match;
  }

  private async tree(): Promise<CategoryDto[]> {
    const { categories, attributes, bookingFields } = await this.load();
    const counts = await this.visibleCounts();
    const attributesOf = (id: string) =>
      attributes
        .filter((attribute) => attribute.categoryId === id)
        .map(toAttributeDto);
    const active = categories.filter((category) => category.isActive);
    return active
      .filter((category) => category.parentId === null)
      .map((category) => ({
        id: category.id,
        slug: category.slug,
        name: category.name,
        iconKey: category.iconKey,
        description: category.description,
        listingCount: counts.byCategory.get(category.id) ?? 0,
        subcategories: active
          .filter((child) => child.parentId === category.id)
          .map((child) => ({
            id: child.id,
            slug: child.slug,
            name: child.name,
            iconKey: child.iconKey,
            listingCount: counts.bySubcategory.get(child.id) ?? 0,
            attributes: attributesOf(child.id),
          })),
        attributes: attributesOf(category.id),
        bookingFields: bookingFields
          .filter((field) => field.categoryId === category.id)
          .map(toBookingFieldDto),
      }));
  }

  /** Publicly visible listings per category and subcategory (same rule as search, FR-008). */
  private async visibleCounts() {
    const qb = this.dataSource
      .getRepository(Listing)
      .createQueryBuilder('listing');
    applyPublicVisibility(qb, { select: false });
    const rows: {
      categoryId: string;
      subcategoryId: string | null;
      count: string;
    }[] = await qb
      .select('listing.categoryId', 'categoryId')
      .addSelect('listing.subcategoryId', 'subcategoryId')
      .addSelect('COUNT(*)', 'count')
      .groupBy('listing.categoryId')
      .addGroupBy('listing.subcategoryId')
      .getRawMany();
    const byCategory = new Map<string, number>();
    const bySubcategory = new Map<string, number>();
    for (const row of rows) {
      const count = Number(row.count);
      byCategory.set(
        row.categoryId,
        (byCategory.get(row.categoryId) ?? 0) + count,
      );
      if (row.subcategoryId) bySubcategory.set(row.subcategoryId, count);
    }
    return { byCategory, bySubcategory };
  }
}

const toBookingFieldDto = (field: CategoryBookingField): BookingFieldDto => ({
  key: field.key,
  section: field.section,
  label: field.label,
  type: field.type,
  required: field.isRequired,
  requiredWhen: field.requiredWhen,
  options: field.options ?? [],
  min: field.min,
  max: field.max,
  placeholder: field.placeholder,
  help: field.help,
});

const toAttributeDto = (
  attribute: CategoryAttribute,
): CategoryAttributeDto => ({
  key: attribute.key,
  label: attribute.label,
  type: attribute.type,
  options: attribute.options ?? [],
  unit: attribute.unit,
  filterable: attribute.isFilterable,
  showOnCard: attribute.showOnCard,
});
