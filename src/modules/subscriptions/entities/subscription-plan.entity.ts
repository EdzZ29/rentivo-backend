import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { MoneyColumn } from '../../../common/money/money-column.js';

export enum BillingPeriod {
  MONTH = 'MONTH',
}

export enum PlanStatus {
  /** Partners can be on this plan now. */
  AVAILABLE = 'AVAILABLE',
  /** Announced, not open yet (shown as "coming soon"). */
  COMING_SOON = 'COMING_SOON',
  /** No longer offered; hidden from the public list. */
  RETIRED = 'RETIRED',
}

/** One feature line of a plan; `key` is stable for feature-based access control later. */
export interface PlanFeature {
  key: string;
  label: string;
}

/**
 * A partner (owner/business) plan (master spec §11, hybrid commission + subscription model).
 * Pricing, commission and features are data, never hard-coded: administrators change them here.
 */
@Entity('subscription_plans')
@Index('subscription_plans_status_sort_idx', ['status', 'sortOrder'])
@Check(
  'subscription_plans_price_chk',
  `"price_amount" IS NULL OR "price_amount" >= 0`,
)
@Check(
  'subscription_plans_commission_chk',
  `"commission_rate" IS NULL OR ("commission_rate" >= 0 AND "commission_rate" <= 100)`,
)
export class SubscriptionPlan extends AppBaseEntity {
  @Column({ type: 'varchar', length: 40, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({ type: 'varchar', length: 120 })
  tagline: string;

  @Column({ type: 'int' })
  sortOrder: number;

  /** Price per billing period; `0.00` = free; null = set in the partner agreement. */
  @MoneyColumn({ nullable: true })
  priceAmount: string | null;

  @Column({ type: 'char', length: 3, default: 'PHP' })
  currency: string;

  @Column({
    type: 'enum',
    enum: BillingPeriod,
    enumName: 'billing_period',
    default: BillingPeriod.MONTH,
  })
  billingPeriod: BillingPeriod;

  /**
   * Platform commission per completed booking, in percent (e.g. `5.0000`). Null = negotiated
   * per partner (the agreed rate is stored with the partner's subscription).
   */
  @Column({ type: 'numeric', precision: 7, scale: 4, nullable: true })
  commissionRate: string | null;

  /** Code of the plan whose features this one includes ("Everything in Starter"). */
  @Column({ type: 'varchar', length: 40, nullable: true })
  includesPlanCode: string | null;

  @ManyToOne(() => SubscriptionPlan, {
    nullable: true,
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({
    name: 'includes_plan_code',
    referencedColumnName: 'code',
    foreignKeyConstraintName: 'subscription_plans_includes_fk',
  })
  includesPlan?: SubscriptionPlan | null;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  features: PlanFeature[];

  @Column({
    type: 'enum',
    enum: PlanStatus,
    enumName: 'plan_status',
    default: PlanStatus.COMING_SOON,
  })
  status: PlanStatus;

  @Column({ type: 'boolean', default: false })
  isRecommended: boolean;
}
