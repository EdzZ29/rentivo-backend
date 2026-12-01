#!/usr/bin/env node
// Catalog performance benchmark (feature 002, SC-002): p95 < 300 ms for search (with facets) and
// detail at 50,000 published listings.
//
// Usage: ENV_FILE=<env file of a *_bench database> node scripts/bench-catalog.mjs [--requests=200]
// The database name MUST end in "_bench" (the script writes 50,000 synthetic rows). It builds,
// migrates, fills the data once, starts the compiled API on BENCH_PORT (default 4099), measures,
// stops the API and exits non-zero when the p95 budget is exceeded.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import pg from 'pg';

const root = resolve(import.meta.dirname, '..');
const envFile = process.env.ENV_FILE ?? '.env';
const envPath = isAbsolute(envFile) ? envFile : join(root, envFile);
if (!existsSync(envPath)) throw new Error(`Env file not found: ${envPath}`);
process.loadEnvFile(envPath);

const TARGET_LISTINGS = 50_000;
const BUDGET_MS = 300;
const port = Number(process.env.BENCH_PORT ?? 4099);
const total = Number(
  process.argv.find((a) => a.startsWith('--requests='))?.split('=')[1] ?? 200,
);

if (!process.env.DATABASE_NAME?.endsWith('_bench')) {
  console.error(
    'Refusing to run: DATABASE_NAME must end in "_bench" (this script writes 50,000 synthetic rows).',
  );
  process.exit(1);
}

const run = (script, args) => {
  const result = spawnSync(
    process.execPath,
    [join(root, 'scripts', script), ...args],
    {
      cwd: root,
      env: { ...process.env, ENV_FILE: envPath },
      stdio: 'inherit',
    },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
};

// 1. Build + migrate.
run('migration.mjs', ['run']);

// 2. Synthetic data (once).
const client = new pg.Client({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT ?? 3000),
  database: process.env.DATABASE_NAME,
  user: process.env.DATABASE_USER,
  password: process.env.DATABASE_PASSWORD,
});
await client.connect();
const existing = Number(
  (
    await client.query(
      `SELECT count(*) FROM listings WHERE slug LIKE 'bench-listing-%'`,
    )
  ).rows[0].count,
);
if (existing < TARGET_LISTINGS) {
  console.log(`Inserting ${TARGET_LISTINGS} synthetic listings…`);
  const started = Date.now();
  await client.query('BEGIN');
  await client.query(`
    INSERT INTO provider_profiles (slug, type, display_name, city, is_verified, member_since)
    SELECT 'bench-provider-' || g,
           (CASE WHEN g % 3 = 0 THEN 'BUSINESS' ELSE 'INDIVIDUAL' END)::provider_type,
           'Bench Provider ' || g,
           (ARRAY['Cebu City','Mandaue City','Lapu-Lapu City','Makati City','Quezon City','Davao City'])[1 + g % 6],
           g % 2 = 0, DATE '2025-01-01'
    FROM generate_series(1, 500) g
    ON CONFLICT (slug) DO NOTHING`);
  await client.query(`
    WITH cities(n, city, lat, lng) AS (VALUES
      (0,'Cebu City',10.3157,123.8854),(1,'Mandaue City',10.3236,123.9223),(2,'Lapu-Lapu City',10.3103,123.9494),
      (3,'Makati City',14.5547,121.0244),(4,'Quezon City',14.6760,121.0437),(5,'Davao City',7.0731,125.6128)),
    tops AS (SELECT id, slug, row_number() OVER (ORDER BY sort_order) - 1 AS n FROM categories WHERE parent_id IS NULL),
    providers AS (SELECT id, row_number() OVER (ORDER BY slug) - 1 AS n FROM provider_profiles WHERE slug LIKE 'bench-provider-%')
    INSERT INTO listings (provider_id, category_id, slug, title, description, attributes, price_hour, price_day,
                          city, area, latitude, longitude, status, rating_avg, review_count, published_at, is_featured)
    SELECT p.id, t.id, 'bench-listing-' || g,
           'Bench ' || (ARRAY['Toyota','Honda','Camera','Condo','Drill','Kayak','Laptop','Guitar'])[1 + g % 8] || ' ' || g,
           'Synthetic listing number ' || g || ' for performance testing in ' || c.city,
           CASE WHEN t.slug = 'cars-and-vehicles' THEN jsonb_build_object(
             'year', 2015 + g % 10, 'transmission', CASE WHEN g % 2 = 0 THEN 'automatic' ELSE 'manual' END,
             'fuel', 'gasoline', 'seats', 4 + g % 10, 'withDriver', g % 5 = 0) ELSE '{}'::jsonb END,
           CASE WHEN g % 3 = 0 THEN (50 + g % 500)::numeric ELSE NULL END,
           (300 + (g * 37) % 9000)::numeric,
           c.city, 'Area ' || (g % 20), c.lat + ((g % 200) - 100) * 0.0005, c.lng + (((g / 200) % 200) - 100) * 0.0005,
           'PUBLISHED', (3 + (g % 20) / 10.0)::numeric(3,2), g % 300, now() - (g % 365) * interval '1 day', g % 97 = 0
    FROM generate_series(1, ${TARGET_LISTINGS}) g
    JOIN cities c ON c.n = g % 6
    JOIN tops t ON t.n = g % 16
    JOIN providers p ON p.n = g % 500
    ON CONFLICT (slug) DO NOTHING`);
  await client.query(`
    INSERT INTO listing_images (listing_id, path, alt_text, width, height, position)
    SELECT l.id, 'demo/illustrations/box.svg', l.title, 640, 400, 0 FROM listings l
    WHERE l.slug LIKE 'bench-listing-%' AND NOT EXISTS (SELECT 1 FROM listing_images i WHERE i.listing_id = l.id)`);
  await client.query('COMMIT');
  await client.query('ANALYZE');
  console.log(`Inserted in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
const published = Number(
  (
    await client.query(
      `SELECT count(*) FROM listings WHERE status = 'PUBLISHED'`,
    )
  ).rows[0].count,
);
await client.end();

// 3. Start the compiled API.
const api = spawn(process.execPath, [join(root, 'dist', 'main.js')], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(port),
    THROTTLE_LIMIT: '100000',
    LOG_LEVEL: 'error',
    SWAGGER_ENABLED: 'false',
  },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const base = `http://localhost:${port}/api/v1`;
try {
  for (let attempt = 0; ; attempt += 1) {
    try {
      if ((await fetch(`${base}/health/ready`)).ok) break;
    } catch {
      // not up yet
    }
    if (attempt > 60) throw new Error('API did not become ready');
    await new Promise((done) => setTimeout(done, 500));
  }

  // 4. Measure.
  const kinds = [
    ['browse', (i) => `/listings?page=${1 + (i % 20)}`],
    [
      'category+price+attr',
      (i) =>
        `/listings?category=cars-and-vehicles&unit=day&minPrice=${1000 + (i % 5) * 200}&maxPrice=6000&attr[transmission]=automatic`,
    ],
    [
      'keyword',
      (i) =>
        `/listings?q=${['toyota', 'camera', 'kayak', 'cebu', 'bench 12'][i % 5]}`,
    ],
    [
      'near+distance',
      (i) =>
        `/listings?lat=${[10.3157, 14.5547, 7.0731][i % 3]}&lng=${[123.8854, 121.0244, 125.6128][i % 3]}&radiusKm=10&sort=distance`,
    ],
    [
      'verified+rating',
      () => `/listings?verifiedOnly=true&minRating=4.5&sort=-rating`,
    ],
    ['detail', (i) => `/listings/bench-listing-${1 + ((i * 7919) % 50000)}`],
  ];
  const timings = new Map(kinds.map(([name]) => [name, []]));
  // Warm-up (connection pool, plans), not measured.
  for (const [, url] of kinds) await fetch(base + url(0));
  for (let i = 0; i < total; i += 1) {
    const [name, url] = kinds[i % kinds.length];
    const started = performance.now();
    const response = await fetch(base + url(i));
    await response.arrayBuffer();
    if (!response.ok) throw new Error(`${name} ${url(i)} → ${response.status}`);
    timings.get(name).push(performance.now() - started);
  }

  const pct = (values, p) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[
      Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
    ];
  };
  const all = [...timings.values()].flat();
  console.log(
    `\nCatalog benchmark — ${published} published listings, ${total} requests`,
  );
  console.log(
    'kind'.padEnd(22),
    'n'.padStart(4),
    'p50 ms'.padStart(8),
    'p95 ms'.padStart(8),
    'max ms'.padStart(8),
  );
  for (const [name, values] of timings) {
    console.log(
      name.padEnd(22),
      String(values.length).padStart(4),
      pct(values, 50).toFixed(1).padStart(8),
      pct(values, 95).toFixed(1).padStart(8),
      Math.max(...values)
        .toFixed(1)
        .padStart(8),
    );
  }
  const p95 = pct(all, 95);
  console.log(
    'ALL'.padEnd(22),
    String(all.length).padStart(4),
    pct(all, 50).toFixed(1).padStart(8),
    p95.toFixed(1).padStart(8),
    Math.max(...all)
      .toFixed(1)
      .padStart(8),
  );
  console.log(
    p95 <= BUDGET_MS
      ? `\nPASS: p95 ${p95.toFixed(1)} ms ≤ ${BUDGET_MS} ms`
      : `\nFAIL: p95 ${p95.toFixed(1)} ms > ${BUDGET_MS} ms`,
  );
  process.exitCode = p95 <= BUDGET_MS ? 0 : 1;
} finally {
  api.kill();
}
