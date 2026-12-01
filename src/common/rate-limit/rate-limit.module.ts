import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { AppConfig } from '../../config/app-config.js';

/**
 * Default per-client limit for every route (FR-025, research R13): 429 RATE_LIMITED with
 * Retry-After. Routes can tighten it with @Throttle() or opt out with @SkipThrottle().
 * Counters are in memory (single instance); with several instances, add shared storage.
 * When authentication arrives (feature 002), import this module after it and track per user.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        throttlers: [
          { ttl: config.throttle.ttlMs, limit: config.throttle.limit },
        ],
        getTracker: (req: Record<string, unknown>) =>
          `ip:${(req as unknown as Request).ip ?? 'unknown'}`,
      }),
    }),
  ],
  providers: [
    // useExisting (not useClass) so tests can replace the guard with overrideProvider().
    ThrottlerGuard,
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
  ],
})
export class RateLimitModule {}
