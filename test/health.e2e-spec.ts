import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './setup/create-test-app.js';

describe('health probes (US3, FR-027, FR-028)', () => {
  describe('with the database up', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp({ env: { THROTTLE_LIMIT: '2' } });
    });

    afterAll(async () => {
      await app.close();
    });

    it('liveness answers ok', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/health/live')
        .expect(200, { status: 'ok' });
    });

    it('readiness reports the database up', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/health/ready')
        .expect(200, { status: 'ok', checks: { database: 'up' } });
    });

    it('is never rate limited', async () => {
      for (let i = 0; i < 5; i += 1) {
        await request(app.getHttpServer())
          .get('/api/v1/health/live')
          .expect(200);
        await request(app.getHttpServer())
          .get('/api/v1/health/ready')
          .expect(200);
      }
    });

    it('carries a trace id', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/health/live');
      expect(res.headers['x-request-id']).toEqual(expect.any(String));
    });
  });

  describe('with the database gone', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp();
      await app.get(DataSource).destroy(); // simulate the connection being lost after startup
    });

    afterAll(async () => {
      await app.close().catch(() => undefined);
    });

    it('readiness answers 503 SERVICE_UNAVAILABLE within 10 s without internal details', async () => {
      const started = Date.now();
      const res = await request(app.getHttpServer()).get(
        '/api/v1/health/ready',
      );
      expect(Date.now() - started).toBeLessThan(10_000);
      expect(res.status).toBe(503);
      expect(res.headers['content-type']).toMatch(
        /^application\/problem\+json/,
      );
      expect(res.body.code).toBe('SERVICE_UNAVAILABLE');
      // No credentials, host:port or driver details in the body.
      expect(res.text).not.toContain(
        process.env.DATABASE_PASSWORD ?? '<unset>',
      );
      expect(res.text).not.toContain(
        `${process.env.DATABASE_HOST}:${process.env.DATABASE_PORT}`,
      );
      expect(res.text).not.toMatch(/ECONN|timeout|pg_|typeorm/i);
    });

    it('liveness stays healthy', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/health/live')
        .expect(200, { status: 'ok' });
    });
  });
});
