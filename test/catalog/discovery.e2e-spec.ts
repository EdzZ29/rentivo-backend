import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from '../setup/create-test-app.js';
import { idOf, visible } from './reference.js';

interface Card {
  id: string;
  title: string;
  badges: string[];
  rating: number;
  reviewCount: number;
}

describe('Landing page discovery (US3, FR-017)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());
  const cards = async (path: string) =>
    (await http().get(path).expect(200)).body.data as Card[];

  beforeAll(async () => {
    app = await createTestApp({ env: { THROTTLE_LIMIT: '10000' } });
  });

  afterAll(async () => {
    await app.close();
  });

  it('featured: only featured listings, default limit 8, cacheable', async () => {
    const res = await http().get('/api/v1/listings/featured').expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    const data = res.body.data as Card[];
    const featured = visible().filter((l) => l.featured);
    expect(data).toHaveLength(Math.min(8, featured.length));
    expect(data.every((c) => c.badges.includes('FEATURED'))).toBe(true);
    const all = await cards('/api/v1/listings/featured?limit=24');
    expect(all.map((c) => c.id).sort()).toEqual(featured.map(idOf).sort());
  });

  it('recommended: available listings by review-weighted rating', async () => {
    const data = await cards('/api/v1/listings/recommended?limit=24');
    expect(data).toHaveLength(24);
    expect(data.every((c) => c.badges.includes('AVAILABLE_NOW'))).toBe(true);
    const score = (c: Card) =>
      (c.reviewCount * c.rating + 10 * 4) / (c.reviewCount + 10);
    const scores = data.map(score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    // A 5.0 with few reviews does not beat a 4.9 with many.
    expect(data[0].reviewCount).toBeGreaterThan(50);
  });

  it('recent: newest published first', async () => {
    const data = await cards('/api/v1/listings/recent?limit=5');
    const newest = [...visible()].sort(
      (a, b) =>
        a.publishedDaysAgo - b.publishedDaysAgo ||
        idOf(a).localeCompare(idOf(b)),
    );
    const ages = data.map(
      (c) => visible().find((l) => idOf(l) === c.id)!.publishedDaysAgo,
    );
    expect(ages).toEqual([...ages].sort((a, b) => a - b));
    expect(ages[0]).toBe(newest[0].publishedDaysAgo);
  });

  it('locations: cities with visible listing counts, most first', async () => {
    const res = await http().get('/api/v1/locations').expect(200);
    const data = res.body.data as { city: string; listingCount: number }[];
    const expected = new Map<string, number>();
    for (const listing of visible())
      expected.set(listing.city, (expected.get(listing.city) ?? 0) + 1);
    const asText = (pairs: [string, number][]) =>
      pairs
        .map(([city, count]) => `${city}:${count}`)
        .sort((a, b) => a.localeCompare(b));
    expect(asText(data.map((d) => [d.city, d.listingCount]))).toEqual(
      asText([...expected.entries()]),
    );
    const counts = data.map((d) => d.listingCount);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(
      (await http().get('/api/v1/locations?limit=2').expect(200)).body.data,
    ).toHaveLength(2);
  });

  it('popular categories: most listings first', async () => {
    const data = (
      await http().get('/api/v1/categories?sort=popular&limit=5').expect(200)
    ).body.data as { listingCount: number }[];
    expect(data.map((c) => c.listingCount)).toEqual(
      data.map((c) => c.listingCount).sort((a, b) => b - a),
    );
  });

  it.each([
    '/api/v1/listings/featured?limit=0',
    '/api/v1/listings/recommended?limit=25',
    '/api/v1/locations?limit=abc',
  ])('rejects %s', async (path) => {
    await http().get(path).expect(422);
  });

  it.each(['featured', 'recommended', 'recent'])(
    'never treats %s as a listing slug',
    async (word) => {
      const res = await http().get(`/api/v1/listings/${word}`).expect(200);
      expect(Array.isArray(res.body.data)).toBe(true);
    },
  );
});
