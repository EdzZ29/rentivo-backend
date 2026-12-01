import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigModule } from '../../config/config.module.js';
import { DatabaseModule } from '../../database/database.module.js';
import { UserRole } from '../auth/entities/user-role.entity.js';
import { User } from '../auth/entities/user.entity.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { ListingsModule } from '../listings/listings.module.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { PartnerSubscription } from '../subscriptions/entities/partner-subscription.entity.js';
import { SubscriptionPlan } from '../subscriptions/entities/subscription-plan.entity.js';
import { DemoAccountsService } from './demo-accounts.service.js';
import { DemoDataService } from './demo-data.service.js';

/**
 * Standalone context for the demo-data CLI (research R12). Not imported by AppModule, so demo
 * code never runs in the request path.
 */
@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    CategoriesModule,
    ProvidersModule,
    ListingsModule,
    TypeOrmModule.forFeature([
      User,
      UserRole,
      SubscriptionPlan,
      PartnerSubscription,
    ]),
  ],
  providers: [DemoDataService, DemoAccountsService],
  exports: [DemoDataService, DemoAccountsService],
})
export class DemoDataModule {}
