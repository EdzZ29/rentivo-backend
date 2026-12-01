import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from '../setup/create-test-app.js';

describe('GET /media/* — public images (US2, research R11)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves a demo car photo usable from another origin', async () => {
    const res = await http()
      .get('/media/demo/cars/toyota-vios.webp')
      .set('Origin', 'http://localhost:3001')
      .expect(200);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(res.headers['cache-control']).toMatch(/max-age=86400/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Number(res.headers['content-length'])).toBeGreaterThan(1000);
  });

  it('serves illustrations as SVG', async () => {
    const res = await http()
      .get('/media/demo/illustrations/kayak.svg')
      .expect(200);
    expect(res.headers['content-type']).toMatch(/^image\/svg\+xml/);
  });

  it('keeps same-origin resource policy outside /media', async () => {
    const res = await http().get('/api/v1/health/live').expect(200);
    expect(res.headers['cross-origin-resource-policy']).toBe('same-origin');
  });

  it.each([
    '/media/demo/cars/nope.webp',
    '/media/',
    '/media/demo/cars',
    '/media/%2e%2e/.env',
    '/media/../package.json',
    '/media/.gitignore',
  ])('answers %s with a Problem Details 404', async (path) => {
    const res = await http().get(path).expect(404);
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
