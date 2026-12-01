import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { MoneyColumn } from '../../../common/money/money-column.js';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { Listing } from './listing.entity.js';

export enum FeeChargeType {
  ONE_TIME = 'ONE_TIME',
  PER_UNIT = 'PER_UNIT',
}

/** An additional charge on a listing (data-model.md `listing_fees`). */
@Entity('listing_fees')
@Check('listing_fees_amount_chk', `amount >= 0`)
export class ListingFee extends AppBaseEntity {
  @Column({ type: 'uuid' })
  listingId: string;

  @ManyToOne(() => Listing, (listing) => listing.fees, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing?: Relation<Listing>;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @MoneyColumn()
  amount: string;

  @Column({ type: 'enum', enum: FeeChargeType, enumName: 'fee_charge_type' })
  chargeType: FeeChargeType;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;
}
