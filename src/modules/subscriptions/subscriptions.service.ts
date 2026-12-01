import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type EntityManager, Not, Repository } from 'typeorm';
import { ValidationProblemException } from '../../common/errors/validation-problem.exception.js';
import { AppException } from '../../common/errors/app.exception.js';
import { PlatformRole } from '../auth/entities/user-role.entity.js';
import type { User } from '../auth/entities/user.entity.js';
import type { PartnerSubscriptionDto } from './dto/partner-subscription.dto.js';
import type { SubscriptionPlanDto } from './dto/subscription-plan.dto.js';
import {
  PartnerSubscription,
  PartnerSubscriptionStatus,
} from './entities/partner-subscription.entity.js';
import {
  PlanStatus,
  SubscriptionPlan,
} from './entities/subscription-plan.entity.js';

/**
 * Maps a stored plan to its public form. The commission rate is deliberately left out: rates are
 * set out in each partner's signed agreement, not published.
 */
export function toPlanDto(plan: SubscriptionPlan): SubscriptionPlanDto {
  return {
    code: plan.code,
    name: plan.name,
    tagline: plan.tagline,
    price:
      plan.priceAmount === null
        ? null
        : { amount: plan.priceAmount, currency: plan.currency },
    billingPeriod: plan.billingPeriod,
    commission: { negotiated: plan.commissionRate === null },
    includesPlanCode: plan.includesPlanCode,
    features: plan.features,
    status: plan.status === PlanStatus.AVAILABLE ? 'AVAILABLE' : 'COMING_SOON',
    recommended: plan.isRecommended,
  };
}

export function toPartnerSubscriptionDto(
  subscription: PartnerSubscription & { plan: SubscriptionPlan },
): PartnerSubscriptionDto {
  return {
    plan: toPlanDto(subscription.plan),
    status: subscription.status,
    termsAcknowledgedAt: subscription.termsAcknowledgedAt.toISOString(),
    agreementSignedAt: subscription.agreementSignedAt?.toISOString() ?? null,
  };
}

const planNotAvailable = (message: string) =>
  new ValidationProblemException([
    { field: 'planCode', code: 'PLAN_NOT_AVAILABLE', message },
  ]);

/** Partner plans (hybrid commission + subscription model) and the plan each owner is on. */
@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectRepository(SubscriptionPlan)
    private readonly plans: Repository<SubscriptionPlan>,
    @InjectRepository(PartnerSubscription)
    private readonly partnerSubscriptions: Repository<PartnerSubscription>,
  ) {}

  /** Plans on offer or announced, in display order (retired plans are hidden). */
  async listPublic(): Promise<SubscriptionPlanDto[]> {
    const rows = await this.plans.find({
      where: { status: Not(PlanStatus.RETIRED) },
      order: { sortOrder: 'ASC', code: 'ASC' },
    });
    return rows.map(toPlanDto);
  }

  /** The signed-in owner's plan and agreement status (404 when the account has none). */
  async findMine(userId: string): Promise<PartnerSubscriptionDto> {
    const subscription = await this.partnerSubscriptions.findOne({
      where: { userId },
      relations: { plan: true },
    });
    if (!subscription) {
      throw new AppException(
        404,
        'PARTNER_SUBSCRIPTION_NOT_FOUND',
        'This account is not on a partner plan.',
      );
    }
    return toPartnerSubscriptionDto(subscription);
  }

  /**
   * The owner dashboard's partner form: joins an open plan after the owner accepts the commission
   * and partner-agreement terms. The plan waits for the signed agreement (PENDING_AGREEMENT); a
   * cancelled plan can be replaced, a current one can't (409).
   */
  async join(
    user: User,
    input: { planCode?: string; acceptPartnerTerms: boolean },
  ): Promise<{ subscription: PartnerSubscriptionDto; plan: SubscriptionPlan }> {
    if (!user.roles?.some((role) => role.role === PlatformRole.PROVIDER)) {
      throw new AppException(
        403,
        'OWNER_ROLE_REQUIRED',
        'Only owner accounts can join a partner plan.',
      );
    }
    if (input.acceptPartnerTerms !== true) {
      throw new ValidationProblemException([
        {
          field: 'acceptPartnerTerms',
          code: 'REQUIRED',
          message:
            'Accept the commission and partner agreement terms to become a partner.',
        },
      ]);
    }
    const plan = await this.resolveSignupPlan(input.planCode);
    const existing = await this.partnerSubscriptions.findOneBy({
      userId: user.id,
    });
    if (existing && existing.status !== PartnerSubscriptionStatus.CANCELLED) {
      throw new AppException(
        409,
        'PARTNER_SUBSCRIPTION_EXISTS',
        'You are already on a partner plan. Contact Rentivo to change it.',
      );
    }
    const saved = await this.partnerSubscriptions.save(
      Object.assign(
        existing ?? this.partnerSubscriptions.create({ userId: user.id }),
        {
          planId: plan.id,
          plan,
          status: PartnerSubscriptionStatus.PENDING_AGREEMENT,
          termsAcknowledgedAt: new Date(),
          agreedCommissionRate: null,
          agreementSignedAt: null,
        },
      ),
    );
    return { subscription: toPartnerSubscriptionDto(saved), plan };
  }

  /**
   * The plan a new owner signs up for: the chosen one, which must be open (AVAILABLE), or by
   * default the recommended open plan, else the first open plan in display order.
   */
  async resolveSignupPlan(code?: string): Promise<SubscriptionPlan> {
    if (code !== undefined) {
      const plan = await this.plans.findOneBy({
        code,
        status: PlanStatus.AVAILABLE,
      });
      if (!plan) throw planNotAvailable('Choose a partner plan that is open.');
      return plan;
    }
    const open = await this.plans.find({
      where: { status: PlanStatus.AVAILABLE },
      order: { sortOrder: 'ASC', code: 'ASC' },
    });
    const plan = open.find((item) => item.isRecommended) ?? open[0];
    if (!plan) throw planNotAvailable('No partner plan is open right now.');
    return plan;
  }

  /**
   * Records the new owner's plan inside the registration transaction. It waits for the signed
   * partner agreement (which sets the commission rate) before it becomes ACTIVE.
   */
  async startForNewOwner(
    manager: EntityManager,
    userId: string,
    plan: SubscriptionPlan,
    termsAcknowledgedAt: Date,
  ): Promise<PartnerSubscription> {
    return manager.save(
      manager.create(PartnerSubscription, {
        userId,
        planId: plan.id,
        status: PartnerSubscriptionStatus.PENDING_AGREEMENT,
        termsAcknowledgedAt,
      }),
    );
  }
}
