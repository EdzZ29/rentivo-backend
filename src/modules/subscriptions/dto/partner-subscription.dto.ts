import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsString, Matches, ValidateIf } from 'class-validator';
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

/** The owner dashboard's partner form: choose a plan and accept the commission and contract terms. */
export class JoinPartnerPlanDto {
  @ApiPropertyOptional({
    maxLength: 40,
    example: 'professional',
    description:
      'An open (AVAILABLE) plan. Omitted: the recommended open plan.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/, { message: 'planCode must be a plan code' })
  planCode?: string;

  @ApiProperty({
    description:
      'Must be true: the owner accepts that Rentivo charges a commission on each completed booking and that the plan is governed by a partner agreement (contract) setting the rate.',
  })
  @IsBoolean()
  acceptPartnerTerms: boolean;
}
