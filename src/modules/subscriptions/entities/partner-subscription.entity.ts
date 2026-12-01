import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
} from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { User } from '../../auth/entities/user.entity.js';
import { SubscriptionPlan } from './subscription-plan.entity.js';

export enum PartnerSubscriptionStatus {
  /** Chosen at sign-up; starts once the partner agreement (contract) is signed. */
  PENDING_AGREEMENT = 'PENDING_AGREEMENT',
  /** Agreement signed; the plan and the agreed commission apply. */
  ACTIVE = 'ACTIVE',
  CANCELLED = 'CANCELLED',
}

/**
 * The plan an owner (PROVIDER) is on. Commission rates are contractual: the rate in the signed
 * partner agreement is stored here and takes precedence over the plan's default. One per account.
 */
@Entity('partner_subscriptions')
@Check(
  'partner_subscriptions_agreed_rate_chk',
  `"agreed_commission_rate" IS NULL OR ("agreed_commission_rate" >= 0 AND "agreed_commission_rate" <= 100)`,
)
export class PartnerSubscription extends AppBaseEntity {
  /** Unique through the one-to-one relation below (REL_ constraint). */
  @Column({ type: 'uuid' })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  planId: string;

  @ManyToOne(() => SubscriptionPlan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_id' })
  plan: SubscriptionPlan;

  @Column({
    type: 'enum',
    enum: PartnerSubscriptionStatus,
    enumName: 'partner_subscription_status',
    default: PartnerSubscriptionStatus.PENDING_AGREEMENT,
  })
  status: PartnerSubscriptionStatus;

  /**
   * When the owner acknowledged, at sign-up, that Rentivo charges a commission on completed
   * bookings and that the plan is governed by a partner agreement.
   */
  @Column({ type: 'timestamptz' })
  termsAcknowledgedAt: Date;

  /** Commission percent from the signed partner agreement; null until it is signed. */
  @Column({ type: 'numeric', precision: 7, scale: 4, nullable: true })
  agreedCommissionRate: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  agreementSignedAt: Date | null;
}
