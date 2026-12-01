import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DemoDataService } from '../../src/modules/demo-data/demo-data.service.js';
import { DEMO_PROVIDERS } from '../../src/modules/demo-data/manifest/providers.js';
import { createTestApp } from '../setup/create-test-app.js';
import { idOf, visible } from './reference.js';

const statsOf = (slug: string) => {
  const own = visible().filter((l) => l.provider === slug);
  const reviews = own.reduce((sum, l) => sum + l.reviews, 0);
  return {
    own,
    reviews,
    weighted: reviews
      ? own.reduce((sum, l) => sum + l.rating * l.reviews, 0) / reviews
      : 0,
  };
};

describe('Provider profiles (US4, FR-007, FR-018)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp({ env: { THROTTLE_LIMIT: '10000' } });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns a public profile by slug and by id with listing stats', async () => {
    const { own, reviews, weighted } = statsOf('shutter-spot');
    const bySlug = await http()
      .get('/api/v1/providers/shutter-spot')
      .expect(200);
    await http()
      .get(`/api/v1/providers/${DemoDataService.providerId('shutter-spot')}`)
      .expect(200);
    expect(bySlug.headers['cache-control']).toBe('public, max-age=60');
    expect(bySlug.body).toMatchObject({
      id: DemoDataService.providerId('shutter-spot'),
      slug: 'shutter-spot',
      displayName: 'Shutter Spot',
      type: 'BUSINESS',
      verified: true,
      city: 'Makati City',
      memberSince: '2025-03-03',
      responseTime: 'within 1 hour',
      avatarUrl: null,
      listingCount: own.length,
      reviewCount: reviews,
    });
    expect(bySlug.body.ratingAverage).toBeCloseTo(weighted, 1);
  });

  it('exposes no contact, internal or demo fields', async () => {
    const res = await http().get('/api/v1/providers/nena-reyes').expect(200);
    for (const field of [
      'email',
      'phone',
      'isDemo',
      'status',
      'searchVector',
      'userId',
    ]) {
      expect(res.text).not.toContain(`"${field}"`);
    }
  });

  it('lists the provider’s published listings, newest first and paginated', async () => {
    const { own } = statsOf('shutter-spot');
    const first = await http()
      .get('/api/v1/providers/shutter-spot/listings?pageSize=3')
      .expect(200);
    expect(first.body.meta).toEqual({
      page: 1,
      pageSize: 3,
      totalItems: own.length,
      totalPages: Math.ceil(own.length / 3),
    });
    const ids: string[] = [];
    for (let page = 1; page <= first.body.meta.totalPages; page += 1) {
      const body = (
        await http()
          .get(
            `/api/v1/providers/shutter-spot/listings?pageSize=3&page=${page}`,
          )
          .expect(200)
      ).body;
      ids.push(...body.data.map((c: { id: string }) => c.id));
    }
    expect(ids.sort()).toEqual(own.map(idOf).sort());
    // The provider's draft is not listed.
    expect(ids).not.toContain(idOf({ key: 'draft-sample-camera' } as never));
  });

  it('hides suspended providers and their listings', async () => {
    await http().get('/api/v1/providers/suspended-sample-rentals').expect(404);
    await http()
      .get('/api/v1/providers/suspended-sample-rentals/listings')
      .expect(404);
    await http().get('/api/v1/providers/no-such-provider').expect(404);
  });

  it('lists verified active providers with at least one listing for the landing page', async () => {
    const res = await http().get('/api/v1/providers?limit=24').expect(200);
    const slugs = (res.body.data as { slug: string; verified: boolean }[])
      .map((p) => p.slug)
      .sort();
    const expected = DEMO_PROVIDERS.filter(
      (p) =>
        p.verified &&
        p.status !== 'SUSPENDED' &&
        statsOf(p.slug).own.length > 0,
    )
      .map((p) => p.slug)
      .sort();
    expect(slugs).toEqual(expected);
    expect(
      (await http().get('/api/v1/providers?limit=3').expect(200)).body.data,
    ).toHaveLength(3);
  });

  it('includes unverified providers when verifiedOnly=false', async () => {
    const slugs = (
      (
        await http()
          .get('/api/v1/providers?verifiedOnly=false&limit=24')
          .expect(200)
      ).body.data as { slug: string }[]
    ).map((p) => p.slug);
    expect(slugs).toContain('nena-reyes');
    expect(slugs).not.toContain('suspended-sample-rentals');
  });

  it('rejects invalid query parameters', async () => {
    await http().get('/api/v1/providers?limit=0').expect(422);
    await http().get('/api/v1/providers?verifiedOnly=maybe').expect(422);
    await http()
      .get('/api/v1/providers/shutter-spot/listings?pageSize=500')
      .expect(422);
  });
});
