import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { CategoriesService } from '../../src/modules/categories/categories.service.js';
import type { DemoListing } from '../../src/modules/demo-data/manifest/listings.js';
import { createTestApp } from '../setup/create-test-app.js';
import {
  haversineMeters,
  hidden,
  idOf,
  isVerified,
  pesos,
  priceOf,
  sortedIds,
  visible,
} from './reference.js';

interface Card {
  id: string;
  title: string;
  price: { unit: string; price: { amount: string; currency: string } };
  rating: number;
  distanceMeters: number | null;
  city: string;
  location: { lat: number; lng: number };
  provider: { verified: boolean };
  badges: string[];
  image: { url: string; alt: string };
}
interface SearchBody {
  data: Card[];
  meta: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  facets: {
    categories: { slug: string; count: number }[];
    price: {
      unit: string;
      min: number;
      max: number;
      buckets: { from: number; to: number; count: number }[];
    };
  };
}

describe('GET /api/v1/listings — search (US1, FR-010–FR-014)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  /** Every result for a query, following pages (pageSize 100). */
  const all = async (
    query: string,
  ): Promise<{ cards: Card[]; body: SearchBody }> => {
    const first = (
      await http().get(`/api/v1/listings?pageSize=100&${query}`).expect(200)
    ).body as SearchBody;
    const cards = [...first.data];
    for (let page = 2; page <= first.meta.totalPages; page += 1) {
      cards.push(
        ...(
          (
            await http()
              .get(`/api/v1/listings?pageSize=100&page=${page}&${query}`)
              .expect(200)
          ).body as SearchBody
        ).data,
      );
    }
    return { cards, body: first };
  };
  const ids = (cards: Card[]) => cards.map((c) => c.id).sort();

  beforeAll(async () => {
    app = await createTestApp({ env: { THROTTLE_LIMIT: '10000' } });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns a first page of every visible listing with totals and cache headers', async () => {
    const res = await http().get('/api/v1/listings').expect(200);
    const body = res.body as SearchBody;
    expect(body.meta).toEqual({
      page: 1,
      pageSize: 20,
      totalItems: visible().length,
      totalPages: Math.ceil(visible().length / 20),
    });
    expect(body.data).toHaveLength(20);
    expect(res.headers['cache-control']).toBe('public, max-age=30');
  });

  it('never returns hidden listings (SC-003)', async () => {
    const { cards } = await all('');
    expect(ids(cards)).toEqual(sortedIds(visible()));
    for (const listing of hidden())
      expect(ids(cards)).not.toContain(idOf(listing));
    expect((await all('q=sample')).cards).toEqual([]);
  });

  it('pages without repeats or gaps in a stable order (SC-004)', async () => {
    const seen: string[] = [];
    let previous = Infinity;
    for (let page = 1; page <= Math.ceil(visible().length / 7); page += 1) {
      const body = (
        await http()
          .get(`/api/v1/listings?pageSize=7&page=${page}&sort=-price`)
          .expect(200)
      ).body as SearchBody;
      for (const card of body.data) {
        const amount = Number(card.price.price.amount);
        expect(amount).toBeLessThanOrEqual(previous);
        previous = amount;
        seen.push(card.id);
      }
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.sort()).toEqual(sortedIds(visible()));
  });

  it('returns an empty page past the end', async () => {
    const body = (await http().get('/api/v1/listings?page=99').expect(200))
      .body as SearchBody;
    expect(body.data).toEqual([]);
    expect(body.meta.totalItems).toBe(visible().length);
  });

  it('combines category, daily price range and an attribute filter', async () => {
    const { cards } = await all(
      'category=cars-and-vehicles&unit=day&minPrice=1500&maxPrice=3000&attr[transmission]=automatic',
    );
    const expected = visible().filter((l) => {
      const day = l.prices.day;
      return (
        l.category === 'cars-and-vehicles' &&
        day &&
        pesos(day) >= 1500 &&
        pesos(day) <= 3000 &&
        l.attributes.transmission === 'automatic'
      );
    });
    expect(expected.length).toBeGreaterThan(0);
    expect(ids(cards)).toEqual(sortedIds(expected));
    for (const card of cards) expect(card.price.unit).toBe('DAY');
  });

  it.each<[string, (l: DemoListing) => boolean]>([
    [
      'category=cars-and-vehicles&subcategory=cars-suv',
      (l) => l.subcategory === 'cars-suv',
    ],
    [
      'category=houses-and-apartments&attr[amenities]=pool',
      (l) =>
        l.category === 'houses-and-apartments' &&
        (l.attributes.amenities as string[]).includes('pool'),
    ],
    [
      'category=cars-and-vehicles&attr[seats]=7..12',
      (l) =>
        l.category === 'cars-and-vehicles' &&
        (l.attributes.seats as number) >= 7 &&
        (l.attributes.seats as number) <= 12,
    ],
    [
      'category=cars-and-vehicles&attr[withDriver]=true&attr[fuel]=diesel',
      (l) =>
        l.category === 'cars-and-vehicles' &&
        l.attributes.withDriver === true &&
        l.attributes.fuel === 'diesel',
    ],
    [
      'category=cameras-and-photography&attr[cameraType]=drone,action',
      (l) => ['drone', 'action'].includes(l.attributes.cameraType as string),
    ],
    ['unit=hour', (l) => l.prices.hour !== undefined],
    [
      'unit=month&maxPrice=7000',
      (l) => l.prices.month !== undefined && pesos(l.prices.month) <= 7000,
    ],
    ['minRating=4.8', (l) => l.rating >= 4.8],
    ['verifiedOnly=true', (l) => isVerified(l)],
    ['availableNow=true', (l) => l.availableNow !== false],
    ['city=davao%20city', (l) => l.city === 'Davao City'],
  ])('%s matches the reference', async (query, predicate) => {
    const expected = visible().filter(predicate);
    expect(expected.length).toBeGreaterThan(0);
    expect(ids((await all(query)).cards)).toEqual(sortedIds(expected));
  });

  it('shows the price of the requested unit', async () => {
    const { cards } = await all('unit=hour');
    for (const card of cards) {
      expect(card.price.unit).toBe('HOUR');
      const listing = visible().find((l) => idOf(l) === card.id)!;
      expect(card.price.price).toEqual({
        amount: listing.prices.hour,
        currency: 'PHP',
      });
    }
  });

  it('falls back day → hour → week → month for unit "any" and keeps money exact (SC-006)', async () => {
    const { cards } = await all('');
    for (const card of cards) {
      const listing = visible().find((l) => idOf(l) === card.id)!;
      expect(card.price.price.amount).toBe(priceOf(listing, 'any'));
      expect(card.price.price.amount).toMatch(/^\d+\.\d{2}$/);
    }
    const room = cards.find((c) => c.title === 'Private room in Lahug')!;
    expect(room.price.unit).toBe('MONTH');
  });

  it('filters by radius and sorts by distance, nearest first', async () => {
    const lat = 10.3157;
    const lng = 123.8854;
    const { cards } = await all(
      `lat=${lat}&lng=${lng}&radiusKm=5&sort=distance`,
    );
    const expected = visible().filter(
      (l) => haversineMeters(lat, lng, l.latitude, l.longitude) <= 5000,
    );
    expect(ids(cards)).toEqual(sortedIds(expected));
    const distances = cards.map((c) => c.distanceMeters!);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    for (const card of cards) {
      const listing = visible().find((l) => idOf(l) === card.id)!;
      expect(
        Math.abs(
          card.distanceMeters! -
            haversineMeters(lat, lng, listing.latitude, listing.longitude),
        ),
      ).toBeLessThan(10);
    }
  });

  it('defaults to distance order when a location is given', async () => {
    const cards = (
      (
        await http()
          .get('/api/v1/listings?lat=14.5547&lng=121.017&radiusKm=20')
          .expect(200)
      ).body as SearchBody
    ).data;
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => c.distanceMeters !== null)).toBe(true);
    expect(cards.map((c) => c.distanceMeters)).toEqual(
      cards.map((c) => c.distanceMeters).sort((a, b) => a! - b!),
    );
  });

  it('ranks title matches above description-only matches', async () => {
    const { cards } = await all('q=family');
    expect(cards[0].title).toBe('3-bedroom family house in Talamban');
    expect(cards.length).toBeGreaterThan(1);
  });

  it('matches partial words and provider names', async () => {
    expect((await all('q=vio')).cards[0].title).toMatch(/Vios/);
    const { cards } = await all('q=Cebu%20Wheels');
    expect(ids(cards)).toEqual(
      sortedIds(visible().filter((l) => l.provider === 'cebu-wheels-rental')),
    );
  });

  it('treats query syntax as plain text', async () => {
    await http()
      .get(
        `/api/v1/listings?q=${encodeURIComponent("vios' OR 1=1 -- & | ! :*")}`,
      )
      .expect(200);
  });

  it('returns facets that ignore their own filter', async () => {
    const body = (
      await http()
        .get(
          '/api/v1/listings?category=cars-and-vehicles&unit=day&minPrice=3000',
        )
        .expect(200)
    ).body as SearchBody;
    // Category counts ignore the category filter but keep the others (unit day, minPrice).
    for (const facet of body.facets.categories) {
      const expected = visible().filter(
        (l) =>
          l.category === facet.slug &&
          l.prices.day &&
          pesos(l.prices.day) >= 3000,
      ).length;
      expect([facet.slug, facet.count]).toEqual([facet.slug, expected]);
    }
    // The histogram ignores the price filter but keeps the category.
    const cars = visible().filter(
      (l) => l.category === 'cars-and-vehicles' && l.prices.day,
    );
    const dayPrices = cars.map((l) => pesos(l.prices.day!));
    expect(body.facets.price.unit).toBe('DAY');
    expect(body.facets.price.min).toBe(Math.min(...dayPrices));
    expect(body.facets.price.max).toBe(Math.max(...dayPrices));
    expect(body.facets.price.buckets.reduce((sum, b) => sum + b.count, 0)).toBe(
      cars.length,
    );
    for (const bucket of body.facets.price.buckets) {
      expect(bucket.count).toBe(
        dayPrices.filter((p) => p >= bucket.from && p <= bucket.to).length,
      );
    }
  });

  it('never exposes exact coordinates or internal fields', async () => {
    const res = await http().get('/api/v1/listings?pageSize=100').expect(200);
    const round3 = (value: number) => Math.round(value * 1000) / 1000;
    for (const card of (res.body as SearchBody).data) {
      const listing = visible().find((l) => idOf(l) === card.id)!;
      expect(card.location).toEqual({
        lat: round3(listing.latitude),
        lng: round3(listing.longitude),
      });
      // Exact coordinates with more precision than ~110 m must not appear anywhere in the body.
      for (const exact of [listing.latitude, listing.longitude]) {
        if (round3(exact) !== exact)
          expect(res.text).not.toContain(String(exact));
      }
    }
    for (const field of [
      'isDemo',
      'is_demo',
      'searchVector',
      'deletedAt',
      'status',
    ])
      expect(res.text).not.toContain(`"${field}"`);
  });

  it('hides listings of a deactivated category from search', async () => {
    const dataSource = app.get(DataSource);
    const categories = app.get(CategoriesService);
    await dataSource.query(
      `UPDATE categories SET is_active = false WHERE slug = 'musical-instruments'`,
    );
    categories.invalidate();
    try {
      const { cards } = await all('');
      const instruments = visible()
        .filter((l) => l.category === 'musical-instruments')
        .map(idOf);
      expect(cards.some((c) => instruments.includes(c.id))).toBe(false);
      await http()
        .get('/api/v1/listings?category=musical-instruments')
        .expect(422);
    } finally {
      await dataSource.query(
        `UPDATE categories SET is_active = true WHERE slug = 'musical-instruments'`,
      );
      categories.invalidate();
    }
  });

  it.each([
    ['attr[transmission]=automatic', 'attr', 'INVALID_COMBINATION'],
    ['minPrice=500&maxPrice=100', 'maxPrice', 'INVALID_COMBINATION'],
    ['radiusKm=5', 'radiusKm', 'INVALID_COMBINATION'],
    ['sort=distance', 'sort', 'INVALID_COMBINATION'],
    ['lat=10.3', 'lng', 'INVALID_COMBINATION'],
    ['category=spaceships', 'category', 'INVALID_VALUE'],
    [
      'category=cars-and-vehicles&subcategory=motorcycles-scooter',
      'subcategory',
      'INVALID_VALUE',
    ],
    [
      'category=cars-and-vehicles&attr[color]=red',
      'attr.color',
      'UNKNOWN_FIELD',
    ],
    [
      'category=cars-and-vehicles&attr[transmission]=cvt',
      'attr.transmission',
      'INVALID_VALUE',
    ],
    ['unit=year', 'unit', 'INVALID_VALUE'],
    ['pageSize=500', 'pageSize', 'OUT_OF_RANGE'],
    ['foo=bar', 'foo', 'UNKNOWN_FIELD'],
  ])('rejects %s with 422 on %s', async (query, field, code) => {
    const res = await http().get(`/api/v1/listings?${query}`).expect(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.errors).toContainEqual(
      expect.objectContaining({ field, code }),
    );
  });
});
