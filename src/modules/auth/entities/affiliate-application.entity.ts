import { Column, Entity, JoinColumn, OneToOne } from 'typeorm';
import { AppBaseEntity } from '../../../database/base.entity.js';
import { User } from './user.entity.js';

export enum AffiliateApplicationStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export const PROMOTIONAL_CHANNELS = [
  'FACEBOOK',
  'INSTAGRAM',
  'TIKTOK',
  'YOUTUBE',
  'WEBSITE_OR_BLOG',
  'OTHER',
] as const;
export type PromotionalChannel = (typeof PROMOTIONAL_CHANNELS)[number];

/**
 * A user's application to join the affiliate program (master spec §7). Submitted at sign-up or
 * later; an administrator approves it, which grants the AFFILIATE role. One per user.
 */
@Entity('affiliate_applications')
export class AffiliateApplication extends AppBaseEntity {
  /** Unique through the one-to-one relation below (REL_ constraint). */
  @Column({ type: 'uuid' })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({
    type: 'enum',
    enum: AffiliateApplicationStatus,
    enumName: 'affiliate_application_status',
    default: AffiliateApplicationStatus.PENDING,
  })
  status: AffiliateApplicationStatus;

  @Column({ type: 'varchar', length: 20, array: true })
  promotionalChannels: PromotionalChannel[];

  @Column({ type: 'varchar', length: 500, nullable: true })
  websiteUrl: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;
}
