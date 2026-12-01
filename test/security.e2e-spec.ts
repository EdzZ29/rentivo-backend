import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './setup/create-test-app.js';
import { TestProbeController } from './setup/test-probe.controller.js';

describe('browser access and protection (US3)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({
      extra: { controllers: [TestProbeController] },
      env: {
        FRONTEND_URL: 'http://localhost:3001',
        THROTTLE_LIMIT: '3',
        THROTTLE_TTL_MS: '60000',
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('CORS (FR-023)', () => {
    it('allows the configured frontend origin with credentials', async () => {
      const res = await http()
        .get('/api/v1/health/live')
        .set('Origin', 'http://localhost:3001');
      expect(res.headers['access-control-allow-origin']).toBe(
        'http://localhost:3001',
      );
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('answers a preflight from the frontend origin', async () => {
      const res = await http()
        .options('/api/v1/test-probe/echo')
        .set('Origin', 'http://localhost:3001')
        .set('Access-Control-Request-Method', 'POST')
        .set(
          'Access-Control-Request-Headers',
          'content-type,authorization,idempotency-key',
        );
      expect(res.status).toBeLessThan(300);
      expect(res.headers['access-control-allow-origin']).toBe(
        'http://localhost:3001',
      );
    });

    it('does not grant access to other origins', async () => {
      const res = await http()
        .get('/api/v1/health/live')
        .set('Origin', 'http://evil.test');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('exposes the trace id header to the browser', async () => {
      const res = await http()
        .get('/api/v1/health/live')
        .set('Origin', 'http://localhost:3001');
      expect(res.headers['access-control-expose-headers']).toMatch(
        /X-Request-Id/i,
      );
    });
  });

  describe('security headers (FR-024)', () => {
    it('sets standard headers and hides the server technology', async () => {
      const res = await http().get('/api/v1/health/live');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBeDefined();
      expect(res.headers['strict-transport-security']).toBeDefined();
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('sets them on error responses too', async () => {
      const res = await http().get('/api/v1/nope');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });
  });

  describe('rate limiting (FR-025)', () => {
    it('answers 429 RATE_LIMITED with Retry-After after the limit', async () => {
      for (let i = 0; i < 3; i += 1) {
        await http().get('/api/v1/test-probe/ok').expect(200);
      }
      const res = await http().get('/api/v1/test-probe/ok');
      expect(res.status).toBe(429);
      expect(res.headers['content-type']).toMatch(
        /^application\/problem\+json/,
      );
      expect(res.body.code).toBe('RATE_LIMITED');
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
      expect(res.body.traceId).toBe(res.headers['x-request-id']);
    });
  });
});
