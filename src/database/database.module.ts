import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfig } from '../config/app-config.js';
import { buildTypeOrmOptions } from './typeorm-options.js';

/**
 * PostgreSQL through TypeORM. Options come from the validated AppConfig (forRootAsync, so the
 * values exist when the factory runs). Startup retries a bounded number of times, then fails
 * so the process supervisor can restart the API (research R2).
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        ...buildTypeOrmOptions(config),
        autoLoadEntities: true,
        retryAttempts: config.database.connectRetries,
        retryDelay: config.database.connectRetryDelayMs,
      }),
    }),
  ],
})
export class DatabaseModule {}
