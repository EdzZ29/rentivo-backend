import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { MoneyColumn } from '../../../common/money/money-column.js';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { User } from '../../auth/entities/user.entity.js';
import { Listing } from '../../listings/entities/listing.entity.js';
import { ProviderProfile } from '../../providers/entities/provider-profile.entity.js';
import type { BookingAnswer } from '../../categories/booking-field-values.js';

export enum BookingStatus {
  /** Sent by the renter; the owner hasn't answered yet. Holds the dates. */
  REQUESTED = 'REQUESTED',
  CONFIRMED = 'CONFIRMED',
  DECLINED = 'DECLINED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
}

/** Statuses that hold the listing's dates (count against its units). */
export const HOLDING_STATUSES = [
  BookingStatus.REQUESTED,
  BookingStatus.CONFIRMED,
] as const;

export enum PaymentMethod {
  /** Paid to the owner at pick-up / check-in (no online payment provider yet). */
  PAY_AT_PICKUP = 'PAY_AT_PICKUP',
}

export type PricingUnit = 'hour' | 'day' | 'week' | 'month';

export interface BookingFeeLine {
  name: string;
  chargeType: 'ONE_TIME' | 'PER_UNIT';
  amount: string;
}

/**
 * A renter's booking of a listing for a period. Prices are a snapshot taken when booking (the
 * listing's prices may change later). `details` holds the answers to the category's booking
 * fields (driver details, guests, venue, …).
 */
@Entity('bookings')
@Check('bookings_period_chk', `end_at > start_at`)
@Check(
  'bookings_money_chk',
  `unit_price >= 0 AND rental_amount >= 0 AND fees_amount >= 0 AND total_amount >= 0 AND coalesce(deposit_amount, 0) >= 0`,
)
@Check('bookings_unit_count_chk', `unit_count >= 1`)
@Check(
  'bookings_pricing_unit_chk',
  `pricing_unit IN ('hour', 'day', 'week', 'month')`,
)
@Index('bookings_listing_period_idx', ['listingId', 'startAt', 'endAt'])
@Index('bookings_renter_idx', ['renterId', 'createdAt'])
@Index('bookings_provider_idx', ['providerId', 'createdAt'])
export class Booking extends AppBaseEntity {
  /** Short code renters and owners quote, e.g. RV-7K2M9QXA. */
  @Column({ type: 'varchar', length: 12, unique: true })
  reference: string;

  @Column({ type: 'uuid' })
  listingId: string;

  @ManyToOne(() => Listing, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'listing_id' })
  listing?: Relation<Listing>;

  @Column({ type: 'uuid' })
  renterId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'renter_id' })
  renter?: Relation<User>;

  @Column({ type: 'uuid' })
  providerId: string;

  @ManyToOne(() => ProviderProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'provider_id' })
  provider?: Relation<ProviderProfile>;

  @Column({
    type: 'enum',
    enum: BookingStatus,
    enumName: 'booking_status',
    default: BookingStatus.REQUESTED,
  })
  status: BookingStatus;

  @Column({ type: 'timestamptz' })
  startAt: Date;

  @Column({ type: 'timestamptz' })
  endAt: Date;

  @Column({ type: 'varchar', length: 5 })
  pricingUnit: PricingUnit;

  @Column({ type: 'int' })
  unitCount: number;

  @MoneyColumn()
  unitPrice: string;

  @MoneyColumn()
  rentalAmount: string;

  @MoneyColumn()
  feesAmount: string;

  @MoneyColumn()
  totalAmount: string;

  @MoneyColumn({ nullable: true })
  depositAmount: string | null;

  @Column({ type: 'char', length: 3, default: 'PHP' })
  currency: string;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  fees: BookingFeeLine[];

  @Column({ type: 'varchar', length: 100 })
  contactName: string;

  @Column({ type: 'varchar', length: 30 })
  contactPhone: string;

  @Column({ type: 'varchar', length: 254 })
  contactEmail: string;

  @Column({ type: 'jsonb', default: () => `'{}'` })
  details: Record<string, BookingAnswer>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  specialRequests: string | null;

  @Column({
    type: 'enum',
    enum: PaymentMethod,
    enumName: 'payment_method',
    default: PaymentMethod.PAY_AT_PICKUP,
  })
  paymentMethod: PaymentMethod;
}
