import { ApiProperty } from '@nestjs/swagger';
import { PartnerSubscriptionStatus } from '../entities/partner-subscription.entity.js';
import { SubscriptionPlanDto } from './subscription-plan.dto.js';

/**
 * The signed-in owner's partner plan and where its agreement stands. The commission rate is not
 * included: it is in the owner's signed partner agreement.
 */
export class PartnerSubscriptionDto {
  @ApiProperty({ type: SubscriptionPlanDto }) plan: SubscriptionPlanDto;

  @ApiProperty({
    enum: PartnerSubscriptionStatus,
    enumName: 'PartnerSubscriptionStatus',
    description:
      'PENDING_AGREEMENT = waiting for the signed partner agreement; ACTIVE = agreement signed, plan running; CANCELLED.',
  })
  status: PartnerSubscriptionStatus;

  @ApiProperty({
    format: 'date-time',
    description:
      'When the owner accepted the commission and partner agreement terms.',
  })
  termsAcknowledgedAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  agreementSignedAt: string | null;
}
