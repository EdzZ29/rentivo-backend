import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PartnerSubscription } from './entities/partner-subscription.entity.js';
import { SubscriptionPlan } from './entities/subscription-plan.entity.js';
import { PartnerSubscriptionsController } from './partner-subscriptions.controller.js';
import { SubscriptionsController } from './subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions.service.js';

/** Partner plans and commission rules (master spec §10–11). */
@Module({
  imports: [TypeOrmModule.forFeature([SubscriptionPlan, PartnerSubscription])],
  controllers: [SubscriptionsController, PartnerSubscriptionsController],
  providers: [SubscriptionsService],
  exports: [TypeOrmModule, SubscriptionsService],
})
export class SubscriptionsModule {}
