import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppConfig } from './app-config.js';
import { validate } from './environment.js';

/**
 * Validates the environment once at startup (the app refuses to boot on invalid settings) and
 * provides the typed AppConfig everywhere. Variables come from the process environment only:
 * `node --env-file=.env` locally, the platform's secrets in production, `.env.test` in tests.
 */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ ignoreEnvFile: true, cache: true, validate }),
  ],
  providers: [
    { provide: AppConfig, useFactory: () => AppConfig.fromEnvironment() },
  ],
  exports: [AppConfig],
})
export class AppConfigModule {}
