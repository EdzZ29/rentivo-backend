import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { Listing } from './listing.entity.js';

/** An ordered listing image; `path` is relative to /media (data-model.md `listing_images`). */
@Entity('listing_images')
@Index('listing_images_position_uq', ['listingId', 'position'], {
  unique: true,
})
export class ListingImage extends AppBaseEntity {
  @Column({ type: 'uuid' })
  listingId: string;

  @ManyToOne(() => Listing, (listing) => listing.images, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'listing_id' })
  listing?: Relation<Listing>;

  @Column({ type: 'varchar', length: 255 })
  path: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  altText: string | null;

  @Column({ type: 'int', nullable: true })
  width: number | null;

  @Column({ type: 'int', nullable: true })
  height: number | null;

  @Column({ type: 'int' })
  position: number;
}
