import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ProblemDetailsFilter } from './common/errors/problem-details.filter.js';
import { RateLimitModule } from './common/rate-limit/rate-limit.module.js';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { AffiliatesModule } from './modules/affiliates/affiliates.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ListingsModule } from './modules/listings/listings.module.js';
import { OwnerModule } from './modules/owner/owner.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { ProvidersModule } from './modules/providers/providers.module.js';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module.js';
import { observeModule } from './observe.js';
import { MailModule } from '@nestjs/mail';
import { AppConfig } from './config/app-config.js';
import { mailOptions } from './config/mail.options.js';

@Module({
  imports: [
    // First, so requests, jobs and errors in every other module are traced.
    observeModule,
    AppConfigModule,
    DatabaseModule,
    MailModule.forRootAsync({
      inject: [AppConfig],
      useFactory: mailOptions,
    }),
    // Before RateLimitModule: the auth guard runs first (see AuthModule).
    AuthModule,
    RateLimitModule,
    HealthModule,
    CategoriesModule,
    ProvidersModule,
    ListingsModule,
    AffiliatesModule,
    SubscriptionsModule,
    OwnerModule,
    BookingsModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: ProblemDetailsFilter }],
})
export class AppModule {}
