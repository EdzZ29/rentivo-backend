import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { MoneyColumn } from '../../../common/money/money-column.js';
import { SoftDeletableEntity } from '../../../database/base.entity.js';
import { decimalNumberTransformer } from '../../../database/decimal-number.transformer.js';
import { Category } from '../../categories/entities/category.entity.js';
import { ProviderProfile } from '../../providers/entities/provider-profile.entity.js';
import { ListingFee } from './listing-fee.entity.js';
import { ListingImage } from './listing-image.entity.js';
import { ListingPolicy } from './listing-policy.entity.js';

export enum ListingStatus {
  DRAFT = 'DRAFT',
  PENDING_REVIEW = 'PENDING_REVIEW',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

/** A category attribute value: select → string or string[], number, boolean, text. */
export type AttributeValue = string | number | boolean | string[];

/** Slugs that collide with static routes under /listings (research R9). */
export const RESERVED_LISTING_SLUGS = [
  'featured',
  'recommended',
  'recent',
  'search',
] as const;

const PUBLISHED = `status = 'PUBLISHED' AND deleted_at IS NULL`;

/** A rentable item or property (data-model.md `listings`). */
@Entity('listings')
@Check(
  'listings_price_present_chk',
  `num_nonnulls(price_hour, price_day, price_week, price_month) >= 1`,
)
@Check(
  'listings_money_non_negative_chk',
  `coalesce(price_hour, 0) >= 0 AND coalesce(price_day, 0) >= 0 AND coalesce(price_week, 0) >= 0 AND coalesce(price_month, 0) >= 0 AND coalesce(deposit_amount, 0) >= 0`,
)
@Check(
  'listings_rating_chk',
  `rating_avg >= 0 AND rating_avg <= 5 AND review_count >= 0`,
)
@Check(
  'listings_duration_chk',
  `(min_duration_hours IS NULL OR min_duration_hours >= 1) AND (max_duration_hours IS NULL OR min_duration_hours IS NULL OR max_duration_hours >= min_duration_hours)`,
)
@Check(
  'listings_coordinates_chk',
  `latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180`,
)
@Check('listings_units_chk', `units_available >= 0`)
@Check(
  'listings_slug_chk',
  `slug NOT IN ('featured', 'recommended', 'recent', 'search')`,
)
@Check(
  'listings_published_at_chk',
  `status <> 'PUBLISHED' OR published_at IS NOT NULL`,
)
@Index('listings_public_idx', ['categoryId', 'publishedAt'], {
  where: PUBLISHED,
})
@Index('listings_price_day_idx', ['priceDay'], { where: PUBLISHED })
@Index('listings_price_hour_idx', ['priceHour'], { where: PUBLISHED })
@Index('listings_featured_idx', ['isFeatured'], {
  where: `is_featured AND ${PUBLISHED}`,
})
@Index('listings_location_idx', ['latitude', 'longitude'])
@Index('listings_provider_idx', ['providerId'])
@Index('listings_subcategory_idx', ['subcategoryId'])
@Index('listings_city_idx', ['city'])
// GIN indexes are created by the migration; TypeORM cannot declare them (synchronize: false).
@Index('listings_search_vector_idx', { synchronize: false })
@Index('listings_attributes_idx', { synchronize: false })
export class Listing extends SoftDeletableEntity {
  @Column({ type: 'uuid' })
  providerId: string;

  @ManyToOne(() => ProviderProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'provider_id' })
  provider?: ProviderProfile;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category?: Category;

  /** Must be a child of categoryId — composite FK in the CreateCatalog migration. */
  @Column({ type: 'uuid', nullable: true })
  subcategoryId: string | null;

  /** Composite FK: (subcategory_id, category_id) must be a (child id, parent id) pair. */
  @ManyToOne(() => Category, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn([
    {
      name: 'subcategory_id',
      referencedColumnName: 'id',
      foreignKeyConstraintName: 'listings_subcategory_in_category_fk',
    },
    { name: 'category_id', referencedColumnName: 'parentId' },
  ])
  subcategory?: Category | null;

  @Column({ type: 'varchar', length: 140, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 120 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', default: () => `'{}'` })
  attributes: Record<string, AttributeValue>;

  @MoneyColumn({ nullable: true })
  priceHour: string | null;

  @MoneyColumn({ nullable: true })
  priceDay: string | null;

  @MoneyColumn({ nullable: true })
  priceWeek: string | null;

  @MoneyColumn({ nullable: true })
  priceMonth: string | null;

  @Column({ type: 'char', length: 3, default: 'PHP' })
  currency: string;

  @MoneyColumn({ nullable: true })
  depositAmount: string | null;

  @Column({ type: 'int', nullable: true })
  minDurationHours: number | null;

  @Column({ type: 'int', nullable: true })
  maxDurationHours: number | null;

  @Column({ type: 'varchar', length: 80 })
  city: string;

  @Column({ type: 'varchar', length: 80 })
  area: string;

  /** Exact position — internal only; public responses round it (FR-019). */
  @Column({
    type: 'numeric',
    precision: 9,
    scale: 6,
    transformer: decimalNumberTransformer,
  })
  latitude: number;

  @Column({
    type: 'numeric',
    precision: 9,
    scale: 6,
    transformer: decimalNumberTransformer,
  })
  longitude: number;

  @Column({
    type: 'enum',
    enum: ListingStatus,
    enumName: 'listing_status',
    default: ListingStatus.DRAFT,
  })
  status: ListingStatus;

  @Column({ type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ type: 'int', default: 1 })
  unitsAvailable: number;

  @Column({ type: 'boolean', default: true })
  isAvailableNow: boolean;

  @Column({
    type: 'numeric',
    precision: 3,
    scale: 2,
    default: 0,
    transformer: decimalNumberTransformer,
  })
  ratingAvg: number;

  @Column({ type: 'int', default: 0 })
  reviewCount: number;

  @Column({ type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ type: 'boolean', default: false })
  isDemo: boolean;

  /** Full-text vector (research R4); maintained by PostgreSQL. */
  @Column({
    type: 'tsvector',
    generatedType: 'STORED',
    asExpression: `setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(area, '') || ' ' || coalesce(city, '')), 'B') || setweight(to_tsvector('simple', coalesce(description, '')), 'C')`,
    select: false,
    insert: false,
    update: false,
  })
  searchVector?: string;

  @OneToMany(() => ListingImage, (image) => image.listing)
  images?: Relation<ListingImage>[];

  @OneToMany(() => ListingFee, (fee) => fee.listing)
  fees?: Relation<ListingFee>[];

  @OneToMany(() => ListingPolicy, (policy) => policy.listing)
  policies?: Relation<ListingPolicy>[];
}
