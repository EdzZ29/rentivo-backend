import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import type { AttributeOption } from './category-attribute.entity.js';
import { Category } from './category.entity.js';

export enum BookingFieldType {
  TEXT = 'TEXT',
  NUMBER = 'NUMBER',
  SELECT = 'SELECT',
  BOOLEAN = 'BOOLEAN',
  /** HH:MM, 24-hour. */
  TIME = 'TIME',
}

/** The field is required only when another field has this value (e.g. address when delivery). */
export interface BookingFieldCondition {
  key: string;
  value: string | boolean;
}

/**
 * A question the renter answers when booking in this category (data, not code, like category
 * attributes): driver details for vehicles, guests for stays, venue for event equipment, …
 */
@Entity('category_booking_fields')
@Index('category_booking_fields_category_key_uq', ['categoryId', 'key'], {
  unique: true,
})
export class CategoryBookingField extends AppBaseEntity {
  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'category_id' })
  category?: Relation<Category>;

  @Column({ type: 'varchar', length: 40 })
  key: string;

  /** Form section the field belongs to, e.g. "Driver details". */
  @Column({ type: 'varchar', length: 40 })
  section: string;

  @Column({ type: 'varchar', length: 80 })
  label: string;

  @Column({
    type: 'enum',
    enum: BookingFieldType,
    enumName: 'booking_field_type',
  })
  type: BookingFieldType;

  @Column({ type: 'boolean', default: false })
  isRequired: boolean;

  @Column({ type: 'jsonb', nullable: true })
  requiredWhen: BookingFieldCondition | null;

  @Column({ type: 'jsonb', nullable: true })
  options: AttributeOption[] | null;

  /** NUMBER bounds (inclusive); TEXT uses `max` as its length limit. */
  @Column({ type: 'int', nullable: true })
  min: number | null;

  @Column({ type: 'int', nullable: true })
  max: number | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  placeholder: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  help: string | null;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;
}
