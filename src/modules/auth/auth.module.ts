import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { PasswordHasher } from './crypto/password-hasher.js';
import { AffiliateApplication } from './entities/affiliate-application.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { UserRole } from './entities/user-role.entity.js';
import { User } from './entities/user.entity.js';
import { RefreshTokensService } from './refresh-tokens.service.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';

/**
 * Accounts, roles, sign-in and sessions. Registers the global AuthGuard, so it must be imported
 * before RateLimitModule (guards run in registration order: authenticate, then throttle).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      UserRole,
      RefreshToken,
      AffiliateApplication,
    ]),
    SubscriptionsModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    RefreshTokensService,
    { provide: PasswordHasher, useValue: new PasswordHasher() },
    AuthGuard,
    { provide: APP_GUARD, useExisting: AuthGuard },
  ],
  exports: [AuthService],
})
export class AuthModule {}
