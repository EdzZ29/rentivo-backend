import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { createLogger } from './common/logging/logger.factory.js';
import { AppConfig } from './config/app-config.js';
import { EnvironmentValidationError } from './config/environment.js';
import { ObserveInstrument } from './observe.js';

async function bootstrap(): Promise<void> {
  // Validate before creating anything, so a bad configuration fails fast with a clear message.
  const config = AppConfig.fromEnvironment();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    logger: createLogger(config),
    rawBody: true, // kept for webhook signature checks (payments feature)
    bodyParser: false, // configured with the size limit in configureApp()
    abortOnError: false, // let bootstrap errors reach the readable handler below
  });
  configureApp(app, config);
  await app.listen(config.app.port);
}

bootstrap().catch((error: unknown) => {
  if (error instanceof EnvironmentValidationError) {
    process.stderr.write(`${error.message}\n`);
  } else {
    process.stderr.write(
      `Rentivo API failed to start: ${describeStartupError(error)}\n`,
    );
  }
  process.exit(1);
});

/** A readable, secret-free reason for a startup failure (spec edge cases). */
function describeStartupError(error: unknown): string {
  const code = (error as { code?: string }).code;
  const port = (error as { port?: number }).port;
  if (code === 'EADDRINUSE')
    return `port ${port ?? ''} is already in use`.trim();
  if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'ENOTFOUND') {
    return 'the database is unreachable after the configured connection attempts';
  }
  if (code === '28P01' || code === '28000')
    return 'the database rejected the credentials';
  if (code === '3D000') return 'the configured database does not exist';
  return error instanceof Error ? error.message : String(error);
}
