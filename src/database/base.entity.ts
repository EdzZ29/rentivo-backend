import {
  CreateDateColumn,
  DeleteDateColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Standard record fields for every entity (data-model.md §3): UUID id (gen_random_uuid()) and
 * UTC timestamps. Columns become `id`, `created_at`, `updated_at` via SnakeNamingStrategy.
 */
export abstract class AppBaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

/**
 * Adds soft deletion (`deleted_at`): `softDelete()` sets it and `find*` hides the row. Use partial
 * unique indexes (`WHERE deleted_at IS NULL`) for uniqueness among live rows.
 */
export abstract class SoftDeletableEntity extends AppBaseEntity {
  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
