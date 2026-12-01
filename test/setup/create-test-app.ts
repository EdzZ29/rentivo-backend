import {
  ConsoleLogger,
  Module,
  type ModuleMetadata,
  type Type,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { AppConfig } from '../../src/config/app-config.js';

export interface TestAppOptions {
  /** Extra controllers/providers mounted next to AppModule (test-only routes). */
  extra?: Pick<ModuleMetadata, 'controllers' | 'providers' | 'imports'>;
  /** Environment overrides applied on top of .env.test for this app. */
  env?: Record<string, string>;
  /** Logger used by the app (default: errors only). */
  logger?: ConsoleLogger;
  /** Hook to override providers before compiling. */
  override?: (builder: ReturnType<typeof Test.createTestingModule>) => void;
}

/** Boots the real AppModule with the same HTTP setup as main.ts, without listening on a port. */
export async function createTestApp(
  options: TestAppOptions = {},
): Promise<NestExpressApplication> {
  const previous: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(options.env ?? {})) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }
  try {
    @Module({ ...options.extra })
    class TestExtrasModule {}

    const builder = Test.createTestingModule({
      imports: [AppModule, TestExtrasModule as Type],
    });
    options.override?.(builder);
    const moduleRef = await builder.compile();
    const app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      rawBody: true,
      logger:
        options.logger ?? new ConsoleLogger({ logLevels: ['error', 'fatal'] }),
    });
    configureApp(app, AppConfig.fromEnvironment());
    await app.init();
    return app;
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
