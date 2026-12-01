import { ApiProperty } from '@nestjs/swagger';
import { MoneyDto } from '../../listings/dto/listing.dto.js';
import { BillingPeriod } from '../entities/subscription-plan.entity.js';

export class PlanFeatureDto {
  @ApiProperty({ example: 'booking_requests' }) key: string;
  @ApiProperty({ example: 'Receive booking requests' }) label: string;
}

/**
 * How the plan's commission works. The rate itself is never published: it is set out in each
 * partner's signed agreement (contractual documents).
 */
export class PlanCommissionDto {
  @ApiProperty({
    description:
      'True when the plan has no default rate and the rate is negotiated with each partner.',
  })
  negotiated: boolean;
}

export class SubscriptionPlanDto {
  @ApiProperty({ example: 'starter' }) code: string;
  @ApiProperty({ example: 'Starter Partner' }) name: string;
  @ApiProperty({ example: 'Best for launch' }) tagline: string;

  @ApiProperty({
    type: MoneyDto,
    nullable: true,
    description:
      'Price per billing period; amount "0.00" = free; null = set in the partner agreement.',
  })
  price: MoneyDto | null;

  @ApiProperty({ enum: BillingPeriod, enumName: 'BillingPeriod' })
  billingPeriod: BillingPeriod;

  @ApiProperty({ type: PlanCommissionDto }) commission: PlanCommissionDto;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'starter',
    description: 'Code of the plan whose features this one also includes.',
  })
  includesPlanCode: string | null;

  @ApiProperty({
    type: [PlanFeatureDto],
    description: "This plan's own features (not those of the included plan).",
  })
  features: PlanFeatureDto[];

  @ApiProperty({
    enum: ['AVAILABLE', 'COMING_SOON'],
    enumName: 'PlanAvailability',
    description:
      'AVAILABLE = partners can join it now; COMING_SOON = announced, not open yet.',
  })
  status: 'AVAILABLE' | 'COMING_SOON';

  @ApiProperty() recommended: boolean;
}

export class SubscriptionPlanListDto {
  @ApiProperty({ type: [SubscriptionPlanDto] }) data: SubscriptionPlanDto[];
}
