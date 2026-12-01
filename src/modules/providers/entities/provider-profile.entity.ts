import { Column, Entity, Index } from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';

export enum ProviderType {
  INDIVIDUAL = 'INDIVIDUAL',
  BUSINESS = 'BUSINESS',
}

export enum ProviderStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
}

/**
 * Public profile of an individual owner or a business (data-model.md `provider_profiles`).
 * Holds no contact data. The auth and business features link it to an account later.
 */
@Entity('provider_profiles')
@Index('provider_profiles_verified_status_idx', ['isVerified', 'status'])
// GIN index created by the migration (TypeORM cannot declare GIN).
@Index('provider_profiles_search_vector_idx', { synchronize: false })
export class ProviderProfile extends AppBaseEntity {
  @Column({ type: 'varchar', length: 100, unique: true })
  slug: string;

  @Column({ type: 'enum', enum: ProviderType, enumName: 'provider_type' })
  type: ProviderType;

  @Column({ type: 'varchar', length: 100 })
  displayName: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  bio: string | null;

  @Column({ type: 'varchar', length: 80 })
  city: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  avatarPath: string | null;

  @Column({ type: 'boolean', default: false })
  isVerified: boolean;

  @Column({
    type: 'enum',
    enum: ProviderStatus,
    enumName: 'provider_status',
    default: ProviderStatus.ACTIVE,
  })
  status: ProviderStatus;

  @Column({ type: 'date' })
  memberSince: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  responseTimeLabel: string | null;

  @Column({ type: 'boolean', default: false })
  isDemo: boolean;

  /** Full-text vector over the display name (research R4); maintained by PostgreSQL. */
  @Column({
    type: 'tsvector',
    generatedType: 'STORED',
    asExpression: `setweight(to_tsvector('simple', coalesce(display_name, '')), 'A')`,
    select: false,
    insert: false,
    update: false,
  })
  searchVector?: string;
}
