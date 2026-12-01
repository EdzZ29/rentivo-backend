import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { CATEGORY_SEED } from '../../src/database/migrations/1795752600000-SeedCategories.js';
import { CategoriesService } from '../../src/modules/categories/categories.service.js';
import { createTestApp } from '../setup/create-test-app.js';
import { visible } from './reference.js';

interface CategoryBody {
  id: string;
  slug: string;
  name: string;
  iconKey: string;
  listingCount: number;
  subcategories: { slug: string; listingCount: number }[];
  attributes: {
    key: string;
    filterable: boolean;
    showOnCard: boolean;
    options: unknown[];
  }[];
}

describe('GET /api/v1/categories (US1, FR-001–FR-004)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists the 16 active categories in display order with cache headers', async () => {
    const res = await http().get('/api/v1/categories').expect(200);
    const data = res.body.data as CategoryBody[];
    expect(data.map((c) => c.slug)).toEqual(CATEGORY_SEED.map((c) => c.slug));
    expect(res.headers['cache-control']).toBe('public, max-age=60');
  });

  it('returns subcategories, attributes and visible listing counts', async () => {
    const data = (await http().get('/api/v1/categories').expect(200)).body
      .data as CategoryBody[];
    const cars = data.find((c) => c.slug === 'cars-and-vehicles')!;
    expect(cars.subcategories.map((s) => s.slug)).toEqual([
      'cars-sedan',
      'cars-hatchback',
      'cars-suv',
      'cars-mpv',
      'cars-pickup',
      'cars-van',
    ]);
    expect(cars.attributes.find((a) => a.key === 'transmission')).toMatchObject(
      { filterable: true, showOnCard: true },
    );
    expect(cars.attributes.find((a) => a.key === 'year')).toMatchObject({
      filterable: false,
    });

    for (const category of data) {
      const expected = visible().filter(
        (l) => l.category === category.slug,
      ).length;
      expect([category.slug, category.listingCount]).toEqual([
        category.slug,
        expected,
      ]);
    }
    const suvs = cars.subcategories.find((s) => s.slug === 'cars-suv')!;
    expect(suvs.listingCount).toBe(
      visible().filter((l) => l.subcategory === 'cars-suv').length,
    );
  });

  it('sorts by popularity and honours limit', async () => {
    const data = (
      await http().get('/api/v1/categories?sort=popular&limit=3').expect(200)
    ).body.data as CategoryBody[];
    expect(data).toHaveLength(3);
    expect(data[0].slug).toBe('cars-and-vehicles');
    expect(data[0].listingCount).toBeGreaterThanOrEqual(data[1].listingCount);
  });

  it('rejects invalid query parameters', async () => {
    await http().get('/api/v1/categories?sort=name').expect(422);
    await http().get('/api/v1/categories?limit=0').expect(422);
  });

  it('returns one category by slug or id, 404 otherwise', async () => {
    const bySlug = await http()
      .get('/api/v1/categories/cameras-and-photography')
      .expect(200);
    await http().get(`/api/v1/categories/${bySlug.body.id}`).expect(200);
    const missing = await http()
      .get('/api/v1/categories/not-a-category')
      .expect(404);
    expect(missing.body.code).toBe('NOT_FOUND');
  });

  it('hides inactive categories', async () => {
    const dataSource = app.get(DataSource);
    const categories = app.get(CategoriesService);
    await dataSource.query(
      `UPDATE categories SET is_active = false WHERE slug = 'party-supplies'`,
    );
    categories.invalidate();
    try {
      const data = (await http().get('/api/v1/categories').expect(200)).body
        .data as CategoryBody[];
      expect(data.map((c) => c.slug)).not.toContain('party-supplies');
      await http().get('/api/v1/categories/party-supplies').expect(404);
    } finally {
      await dataSource.query(
        `UPDATE categories SET is_active = true WHERE slug = 'party-supplies'`,
      );
      categories.invalidate();
    }
  });
});
