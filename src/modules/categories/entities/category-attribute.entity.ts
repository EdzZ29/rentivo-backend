import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { Category } from './category.entity.js';

export enum AttributeType {
  SINGLE_SELECT = 'SINGLE_SELECT',
  MULTI_SELECT = 'MULTI_SELECT',
  NUMBER = 'NUMBER',
  BOOLEAN = 'BOOLEAN',
  TEXT = 'TEXT',
}

export interface AttributeOption {
  value: string;
  label: string;
}

/** A category-specific listing field (data-model.md `category_attributes`). */
@Entity('category_attributes')
@Index('category_attributes_category_key_uq', ['categoryId', 'key'], {
  unique: true,
})
export class CategoryAttribute extends AppBaseEntity {
  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.attributes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'category_id' })
  category?: Relation<Category>;

  @Column({ type: 'varchar', length: 40 })
  key: string;

  @Column({ type: 'varchar', length: 60 })
  label: string;

  @Column({ type: 'enum', enum: AttributeType, enumName: 'attribute_type' })
  type: AttributeType;

  @Column({ type: 'jsonb', nullable: true })
  options: AttributeOption[] | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit: string | null;

  @Column({ type: 'boolean', default: false })
  isFilterable: boolean;

  @Column({ type: 'boolean', default: false })
  showOnCard: boolean;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;
}
