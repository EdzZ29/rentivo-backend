import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { createLogger } from '../../common/logging/logger.factory.js';
import { AppConfig } from '../../config/app-config.js';
import { EnvironmentValidationError } from '../../config/environment.js';
import { DemoDataModule } from './demo-data.module.js';
import { DEMO_PASSWORD, DemoAccountsService } from './demo-accounts.service.js';
import { DemoDataService } from './demo-data.service.js';

/**
 * Demo data CLI (FR-020, FR-021):
 *   node dist/modules/demo-data/demo-data.cli.js seed|reset|accounts [--force-production]
 * Run through `npm run demo:seed` / `demo:reset` / `demo:accounts` (scripts/demo-data.mjs).
 * `accounts` creates or resets the renter, owner and admin demo logins.
 */
async function main(): Promise<void> {
  const [command, ...flags] = process.argv.slice(2);
  if (command !== 'seed' && command !== 'reset' && command !== 'accounts') {
    throw new UsageError(
      'Usage: demo-data <seed|reset|accounts> [--force-production]',
    );
  }
  const config = AppConfig.fromEnvironment();
  if (config.app.isProduction && !flags.includes('--force-production')) {
    throw new UsageError(
      `Refusing to ${command} demo data in production. Pass --force-production if you really mean it.`,
    );
  }
  const app = await NestFactory.createApplicationContext(DemoDataModule, {
    logger: createLogger(config),
    abortOnError: false,
  });
  try {
    if (command === 'accounts') {
      const accounts = await app.get(DemoAccountsService).seed();
      for (const { email, roles } of accounts) {
        process.stdout.write(`${email}  [${roles.join(', ')}]\n`);
      }
      process.stdout.write(`password for all: ${DEMO_PASSWORD}\n`);
      return;
    }
    const service = app.get(DemoDataService);
    const counts =
      command === 'seed' ? await service.seed() : await service.reset();
    process.stdout.write(`demo ${command}: ${JSON.stringify(counts)}\n`);
  } finally {
    await app.close();
  }
}

class UsageError extends Error {}

main().catch((error: unknown) => {
  if (
    error instanceof UsageError ||
    error instanceof EnvironmentValidationError
  ) {
    process.stderr.write(`${error.message}\n`);
  } else {
    process.stderr.write(
      `Demo data failed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
  }
  process.exit(1);
});
