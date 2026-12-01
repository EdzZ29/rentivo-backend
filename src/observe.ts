import { createObserveModule } from '@nestjs/observe';

/**
 * NestJS Observe (traces, errors, logs). One call shared by AppModule and main.ts.
 * Reporting is enabled only in production and only once the project is linked
 * (`npx @nestjs/observe link` writes OBSERVE_APP_KEY / OBSERVE_APP_SECRET to .env).
 */
export const { ObserveModule, ObserveInstrument } = createObserveModule();

export const observeModule = ObserveModule.forRoot({
  enabled:
    process.env.NODE_ENV === 'production' &&
    Boolean(process.env.OBSERVE_APP_KEY),
  appKey: process.env.OBSERVE_APP_KEY ?? '',
  appSecret: process.env.OBSERVE_APP_SECRET ?? '',
  serviceId: 'rentivo-backend',
  http: { ignore: ['/api/v1/health/live', '/api/v1/health/ready'] },
});
