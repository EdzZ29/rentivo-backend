import { VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { MEDIA_ROUTE } from './common/media/media-url.js';
import { outsideApiNotFoundMiddleware } from './common/middleware/outside-api-not-found.middleware.js';
import { requestLoggingMiddleware } from './common/middleware/request-logging.middleware.js';
import { traceIdMiddleware } from './common/middleware/trace-id.middleware.js';
import { setupSwagger } from './common/swagger/swagger.setup.js';
import { createValidationPipe } from './common/validation/validation.pipe.js';
import type { AppConfig } from './config/app-config.js';

/**
 * The single place where HTTP behaviour is configured. `main.ts` and the e2e tests both call
 * it, so tests exercise exactly what production runs (plan: Structure Decision).
 * Order matters: trace id first, so every later failure carries it.
 */
export function configureApp(
  app: NestExpressApplication,
  config: AppConfig,
): void {
  app.disable('x-powered-by');
  app.set('trust proxy', config.http.trustProxy);

  app.use(traceIdMiddleware);
  app.use(requestLoggingMiddleware);
  app.use(helmet());
  app.enableCors({
    origin: config.cors.origins,
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Idempotency-Key',
      'X-Request-Id',
    ],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  });

  // Public images at /media (research R11). Cross-origin so the web app (another origin) can show
  // them; helmet keeps `same-origin` everywhere else. Missing files fall through to the 404 below.
  app.useStaticAssets(config.media.root, {
    prefix: `${MEDIA_ROUTE}/`,
    index: false,
    dotfiles: 'ignore',
    redirect: false,
    maxAge: '1d',
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  });
  app.use(outsideApiNotFoundMiddleware);

  // `attr[bodyType]=sedan,suv` → { attr: { bodyType: 'sedan,suv' } } (research R8).
  app.set('query parser', 'extended');

  app.useBodyParser('json', { limit: config.http.bodyLimit });
  app.useBodyParser('urlencoded', {
    limit: config.http.bodyLimit,
    extended: true,
  });

  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(createValidationPipe());

  if (config.swagger.enabled) setupSwagger(app);

  app.enableShutdownHooks();
}
