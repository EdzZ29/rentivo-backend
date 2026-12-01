import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { AppConfig } from '../../config/app-config.js';
import { HealthController } from './health.controller.js';

/**
 * On SIGTERM, terminus answers readiness with 503 for SHUTDOWN_GRACE_MS before Nest closes, so
 * the orchestrator stops routing traffic first (FR-029).
 */
@Module({
  imports: [
    TerminusModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        gracefulShutdownTimeoutMs: config.http.shutdownGraceMs,
        logger: false,
      }),
    }),
  ],
  controllers: [HealthController],
})
export class HealthModule {}
