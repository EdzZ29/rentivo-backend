import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { DemoDataModule } from '../../src/modules/demo-data/demo-data.module.js';
import { DemoDataService } from '../../src/modules/demo-data/demo-data.service.js';
import { DEMO_LISTINGS } from '../../src/modules/demo-data/manifest/listings.js';
import { DEMO_PROVIDERS } from '../../src/modules/demo-data/manifest/providers.js';

const root = resolve(import.meta.dirname, '..', '..');

describe('Demo data load and reset (US5, FR-020–FR-022, SC-005)', () => {
  let context: INestApplicationContext;
  let service: DemoDataService;
  let dataSource: DataSource;
  const count = async (sql: string): Promise<number> =>
    Number((await dataSource.query(sql))[0].count);

  beforeAll(async () => {
    context = await NestFactory.createApplicationContext(DemoDataModule, {
      logger: false,
    });
    service = context.get(DemoDataService);
    dataSource = context.get(DataSource);
  });

  afterAll(async () => {
    // Leave the database as the other catalog tests expect it.
    await dataSource.query(
      `DELETE FROM listings WHERE slug = 'not-demo-listing-x1y2z3'`,
    );
    await dataSource.query(
      `DELETE FROM provider_profiles WHERE slug = 'not-demo-provider'`,
    );
    await service.seed();
    await context.close();
  });

  it('meets the demo data volume (FR-022)', async () => {
    const counts = await service.seed();
    expect(counts.providers).toBe(DEMO_PROVIDERS.length);
    expect(counts.listings).toBe(DEMO_LISTINGS.length);
    expect(DEMO_PROVIDERS.length).toBeGreaterThanOrEqual(12);
    const visibleCategories = await count(`
      SELECT count(DISTINCT l.category_id) AS count FROM listings l
      JOIN provider_profiles p ON p.id = l.provider_id
      WHERE l.is_demo AND l.status = 'PUBLISHED' AND p.status = 'ACTIVE'`);
    expect(visibleCategories).toBeGreaterThanOrEqual(12);
    expect(
      await count(
        `SELECT count(DISTINCT city) AS count FROM listings WHERE is_demo`,
      ),
    ).toBeGreaterThanOrEqual(4);
    expect(
      await count(
        `SELECT count(*) AS count FROM listings l WHERE l.is_demo AND NOT EXISTS (SELECT 1 FROM listing_images i WHERE i.listing_id = l.id)`,
      ),
    ).toBe(0);
    expect(
      await count(
        `SELECT count(*) AS count FROM listing_images i JOIN listings l ON l.id = i.listing_id WHERE l.is_demo AND i.path LIKE 'demo/cars/%'`,
      ),
    ).toBe(15); // 13 cars + 2 hidden samples
  });

  it('is idempotent: seeding twice gives identical counts and ids (SC-005)', async () => {
    const first = await service.seed();
    const ids1: { id: string }[] = await dataSource.query(
      `SELECT id FROM listings WHERE is_demo ORDER BY id`,
    );
    const second = await service.seed();
    const ids2: { id: string }[] = await dataSource.query(
      `SELECT id FROM listings WHERE is_demo ORDER BY id`,
    );
    expect(second).toEqual(first);
    expect(ids2).toEqual(ids1);
  });

  it('reset removes only demo records and keeps categories (SC-005)', async () => {
    const categoriesBefore = await count(
      `SELECT count(*) AS count FROM categories`,
    );
    const [{ id: providerId }]: { id: string }[] = await dataSource.query(
      `INSERT INTO provider_profiles (slug, type, display_name, city, member_since) VALUES ('not-demo-provider', 'INDIVIDUAL', 'Real person', 'Cebu City', '2026-01-01') RETURNING id`,
    );
    await dataSource.query(
      `INSERT INTO listings (provider_id, category_id, slug, title, description, price_day, city, area, latitude, longitude, status, published_at)
       VALUES ($1, 'a1000000-0000-4000-8000-000000000016', 'not-demo-listing-x1y2z3', 'Real listing', 'x', 100, 'Cebu City', 'Lahug', 10.33, 123.9, 'PUBLISHED', now())`,
      [providerId],
    );

    const counts = await service.reset();
    expect(counts).toEqual({
      providers: 0,
      listings: 0,
      published: 0,
      images: 0,
    });
    expect(
      await count(
        `SELECT count(*) AS count FROM listings WHERE slug = 'not-demo-listing-x1y2z3'`,
      ),
    ).toBe(1);
    expect(
      await count(
        `SELECT count(*) AS count FROM provider_profiles WHERE slug = 'not-demo-provider'`,
      ),
    ).toBe(1);
    expect(await count(`SELECT count(*) AS count FROM categories`)).toBe(
      categoriesBefore,
    );
    expect(
      await count(
        `SELECT count(*) AS count FROM listing_policies p LEFT JOIN listings l ON l.id = p.listing_id WHERE l.id IS NULL`,
      ),
    ).toBe(0);
  });

  it('refuses to run in production without --force-production (FR-021)', async () => {
    await service.seed();
    const before = spawnSync(
      process.execPath,
      [join(root, 'scripts', 'demo-data.mjs'), 'reset', '--skip-build'],
      {
        cwd: root,
        env: {
          ...process.env,
          ENV_FILE: process.env.E2E_ENV_FILE ?? '.env.test',
          NODE_ENV: 'production',
          JWT_SECRET: 'p'.repeat(40),
          JWT_REFRESH_SECRET: 'q'.repeat(40),
        },
        encoding: 'utf8',
      },
    );
    expect(before.status).not.toBe(0);
    expect(before.stderr).toContain(
      'Refusing to reset demo data in production',
    );
    // Nothing was removed.
    expect((await service.counts()).listings).toBe(DEMO_LISTINGS.length);
  });
});
