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

/** An ordered rental policy line (data-model.md `listing_policies`). */
@Entity('listing_policies')
@Index('listing_policies_position_uq', ['listingId', 'position'], {
  unique: true,
})
export class ListingPolicy extends AppBaseEntity {
  @Column({ type: 'uuid' })
  listingId: string;

  @ManyToOne(() => Listing, (listing) => listing.policies, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'listing_id' })
  listing?: Relation<Listing>;

  @Column({ type: 'varchar', length: 300 })
  text: string;

  @Column({ type: 'int' })
  position: number;
}
