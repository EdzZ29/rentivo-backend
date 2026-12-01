import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { listingSlug } from '../../src/common/text/slug.js';
import { DEMO_LISTINGS } from '../../src/modules/demo-data/manifest/listings.js';
import { createTestApp } from '../setup/create-test-app.js';
import { hidden, idOf, visible } from './reference.js';

const demo = (key: string) => DEMO_LISTINGS.find((l) => l.key === key)!;
const slugOf = (key: string) => listingSlug(demo(key).title, `demo:${key}`);

describe('GET /api/v1/listings/:idOrSlug (US2, FR-015, FR-016, FR-019)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp({ env: { THROTTLE_LIMIT: '10000' } });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns the full public detail by slug and by id', async () => {
    const innova = demo('toyota-innova-makati');
    const bySlug = await http()
      .get(`/api/v1/listings/${slugOf('toyota-innova-makati')}`)
      .expect(200);
    const byId = await http()
      .get(`/api/v1/listings/${idOf(innova)}`)
      .expect(200);
    expect(byId.body).toEqual(bySlug.body);
    expect(bySlug.headers['cache-control']).toBe('public, max-age=30');

    const body = bySlug.body;
    expect(body).toMatchObject({
      id: idOf(innova),
      slug: slugOf('toyota-innova-makati'),
      title: innova.title,
      description: innova.description,
      category: { slug: 'cars-and-vehicles', iconKey: 'car' },
      subcategory: { slug: 'cars-mpv' },
      price: { unit: 'DAY', price: { amount: '3500.00', currency: 'PHP' } },
      prices: [{ unit: 'DAY', price: { amount: '3500.00', currency: 'PHP' } }],
      deposit: { amount: '0.00', currency: 'PHP' },
      fees: [
        {
          name: 'Overtime per hour beyond 10 hours',
          amount: { amount: '300.00', currency: 'PHP' },
          chargeType: 'PER_UNIT',
        },
      ],
      minDurationHours: 10,
      maxDurationHours: null,
      policies: innova.policies,
      unitsAvailable: 4,
      availableNow: true,
      city: 'Makati City',
      area: 'Legazpi Village',
      provider: {
        slug: 'metro-drive-ph',
        displayName: 'Metro Drive PH',
        type: 'BUSINESS',
        verified: true,
        memberSince: '2023-11-05',
        responseTime: 'within 30 minutes',
      },
      badges: ['FEATURED', 'AVAILABLE_NOW'],
    });
    expect(body.images).toEqual([
      {
        url: 'http://localhost:4000/media/demo/cars/toyota-innova.webp',
        alt: innova.imageAlt,
        width: 1200,
        height: 750,
      },
    ]);
    expect(body.attributes).toEqual([
      {
        key: 'year',
        label: 'Year',
        value: 2023,
        displayValue: '2023',
        unit: null,
      },
      {
        key: 'transmission',
        label: 'Transmission',
        value: 'automatic',
        displayValue: 'Automatic',
        unit: null,
      },
      {
        key: 'fuel',
        label: 'Fuel',
        value: 'diesel',
        displayValue: 'Diesel',
        unit: null,
      },
      {
        key: 'seats',
        label: 'Seats',
        value: 7,
        displayValue: '7 seats',
        unit: 'seats',
      },
      {
        key: 'withDriver',
        label: 'Driver available',
        value: true,
        displayValue: 'Yes',
        unit: null,
      },
    ]);
    expect(Date.parse(body.publishedAt)).not.toBeNaN();
  });

  it('lists every offered price from hour to month', async () => {
    const body = (
      await http()
        .get(`/api/v1/listings/${slugOf('honda-click-cebu')}`)
        .expect(200)
    ).body;
    expect(body.prices.map((p: { unit: string }) => p.unit)).toEqual([
      'HOUR',
      'DAY',
      'WEEK',
    ]);
  });

  it('includes the provider profile with review-weighted rating', async () => {
    const body = (
      await http()
        .get(`/api/v1/listings/${slugOf('toyota-vios-cebu')}`)
        .expect(200)
    ).body;
    const own = visible().filter((l) => l.provider === 'cebu-wheels-rental');
    const reviews = own.reduce((sum, l) => sum + l.reviews, 0);
    const weighted =
      own.reduce((sum, l) => sum + l.rating * l.reviews, 0) / reviews;
    expect(body.provider).toMatchObject({
      listingCount: own.length,
      reviewCount: reviews,
    });
    expect(body.provider.ratingAverage).toBeCloseTo(weighted, 1);
  });

  it('never exposes exact coordinates or internal fields', async () => {
    const vios = demo('toyota-vios-cebu');
    const res = await http()
      .get(`/api/v1/listings/${slugOf('toyota-vios-cebu')}`)
      .expect(200);
    expect(res.body.location).toEqual({
      lat: Math.round(vios.latitude * 1000) / 1000,
      lng: Math.round(vios.longitude * 1000) / 1000,
    });
    for (const field of [
      'isDemo',
      'searchVector',
      'deletedAt',
      'status',
      'latitude',
      'longitude',
      'providerId',
    ]) {
      expect(res.text).not.toContain(`"${field}"`);
    }
  });

  it.each(hidden().map((l) => [l.key]))(
    'answers 404 for hidden listing %s',
    async (key) => {
      const res = await http()
        .get(`/api/v1/listings/${slugOf(key)}`)
        .expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
      await http()
        .get(`/api/v1/listings/${idOf(demo(key))}`)
        .expect(404);
    },
  );

  it('answers 404 for unknown ids and slugs', async () => {
    await http()
      .get('/api/v1/listings/00000000-0000-4000-8000-000000000000')
      .expect(404);
    await http().get('/api/v1/listings/no-such-listing').expect(404);
  });

  describe('similar listings', () => {
    it('returns up to 8 visible listings of the same category, preferring the subcategory', async () => {
      const res = await http()
        .get(`/api/v1/listings/${slugOf('toyota-fortuner-qc')}/similar`)
        .expect(200);
      const cards = res.body.data as {
        id: string;
        category: { slug: string };
      }[];
      expect(cards.length).toBeGreaterThan(0);
      expect(cards.length).toBeLessThanOrEqual(8);
      expect(cards.map((c) => c.id)).not.toContain(
        idOf(demo('toyota-fortuner-qc')),
      );
      expect(cards.every((c) => c.category.slug === 'cars-and-vehicles')).toBe(
        true,
      );
      const suvs = visible()
        .filter(
          (l) => l.subcategory === 'cars-suv' && l.key !== 'toyota-fortuner-qc',
        )
        .map(idOf);
      expect(
        cards
          .slice(0, suvs.length)
          .map((c) => c.id)
          .sort(),
      ).toEqual(suvs.sort());
      for (const listing of hidden())
        expect(cards.map((c) => c.id)).not.toContain(idOf(listing));
    });

    it('honours limit and 404s for hidden listings', async () => {
      const res = await http()
        .get(`/api/v1/listings/${slugOf('toyota-vios-cebu')}/similar?limit=3`)
        .expect(200);
      expect(res.body.data).toHaveLength(3);
      await http()
        .get(`/api/v1/listings/${slugOf('toyota-vios-cebu')}/similar?limit=9`)
        .expect(422);
      await http()
        .get(`/api/v1/listings/${slugOf('draft-sample-camera')}/similar`)
        .expect(404);
    });
  });
});
