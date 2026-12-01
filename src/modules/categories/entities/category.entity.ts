import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
  Unique,
} from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { CategoryAttribute } from './category-attribute.entity.js';

/**
 * A rental category or subcategory (one level). Data, not code: managed by administrators
 * (master spec §5). data-model.md `categories`.
 */
@Entity('categories')
@Index('categories_parent_order_idx', ['parentId', 'sortOrder'])
// Target of the listings (subcategory_id, category_id) composite FK.
@Unique('categories_id_parent_uq', ['id', 'parentId'])
export class Category extends AppBaseEntity {
  @Column({ type: 'uuid', nullable: true })
  parentId: string | null;

  @ManyToOne(() => Category, (category) => category.children, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'parent_id' })
  parent?: Category | null;

  @OneToMany(() => Category, (category) => category.parent)
  children?: Category[];

  @Column({ type: 'varchar', length: 80, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'varchar', length: 240, nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 40 })
  iconKey: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @OneToMany(() => CategoryAttribute, (attribute) => attribute.category)
  attributes?: Relation<CategoryAttribute>[];
}
