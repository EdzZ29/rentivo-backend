import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DataSource, type MigrationInterface } from 'typeorm';
import { AppConfig } from '../src/config/app-config.js';
import { buildTypeOrmOptions } from '../src/database/typeorm-options.js';

const root = resolve(import.meta.dirname, '..');

/**
 * The same options the migration CLI uses, with every compiled migration (built by globalSetup).
 * TypeORM's own file loader does not work inside Vitest's module runner, so the files are
 * imported here and passed as classes; every *.js file in the folder is still picked up.
 */
async function createMigrationDataSource(): Promise<DataSource> {
  const folder = join(root, 'dist', 'database', 'migrations');
  const files = readdirSync(folder)
    .filter((file) => file.endsWith('.js'))
    .sort();
  const migrations: Array<new () => MigrationInterface> = [];
  for (const file of files) {
    const module = (await import(
      pathToFileURL(join(folder, file)).href
    )) as Record<string, unknown>;
    for (const exported of Object.values(module)) {
      if (typeof exported === 'function')
        migrations.push(exported as new () => MigrationInterface);
    }
  }
  return new DataSource({
    ...buildTypeOrmOptions(AppConfig.fromEnvironment()),
    migrations,
  });
}

describe('migrations on an empty database (SC-004)', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await createMigrationDataSource();
    await dataSource.initialize();
    // Start from an empty database.
    await dataSource.query('DROP SCHEMA IF EXISTS public CASCADE');
    await dataSource.query('CREATE SCHEMA public');
    await dataSource.query('DROP EXTENSION IF EXISTS "btree_gist"');
    await dataSource.query('DROP EXTENSION IF EXISTS "pgcrypto"');
  });

  afterAll(async () => {
    // Leave the database fully migrated, with demo data, for the other e2e files.
    await dataSource.runMigrations({ transaction: 'all' });
    await dataSource.destroy();
    const seed = spawnSync(
      process.execPath,
      [join(root, 'scripts', 'demo-data.mjs'), 'seed', '--skip-build'],
      {
        cwd: root,
        env: {
          ...process.env,
          ENV_FILE: process.env.E2E_ENV_FILE ?? '.env.test',
          LOG_LEVEL: 'error',
        },
        stdio: 'ignore',
      },
    );
    if (seed.status !== 0)
      throw new Error('Re-seeding demo data after the migration test failed.');
  });

  const extensions = async (): Promise<string[]> => {
    const rows: { extname: string }[] = await dataSource.query(
      `SELECT extname FROM pg_extension WHERE extname IN ('pgcrypto', 'btree_gist') ORDER BY extname`,
    );
    return rows.map((row) => row.extname);
  };

  it('finds the compiled migrations', () => {
    expect(dataSource.migrations.map((migration) => migration.name)).toContain(
      'InitPlatform1795748975134',
    );
  });

  it('applies every migration from zero', async () => {
    const applied = await dataSource.runMigrations({ transaction: 'all' });
    expect(applied.map((migration) => migration.name)).toContain(
      'InitPlatform1795748975134',
    );

    const recorded: { name: string }[] = await dataSource.query(
      'SELECT name FROM migrations',
    );
    expect(recorded.map((row) => row.name)).toContain(
      'InitPlatform1795748975134',
    );
    expect(await extensions()).toEqual(['btree_gist', 'pgcrypto']);
  });

  it('reverts every migration, then applies them all again', async () => {
    const count = dataSource.migrations.length;
    for (let i = 0; i < count; i += 1) {
      await dataSource.undoLastMigration({ transaction: 'all' });
    }
    expect(await dataSource.query('SELECT name FROM migrations')).toEqual([]);
    expect(await extensions()).toEqual([]);

    const reapplied = await dataSource.runMigrations({ transaction: 'all' });
    expect(reapplied).toHaveLength(count);
    expect(await extensions()).toEqual(['btree_gist', 'pgcrypto']);
  });

  it('never synchronizes the schema from entities', () => {
    expect(dataSource.options.synchronize).toBe(false);
  });

  it('provides the 16 platform categories after migrating (FR-003)', async () => {
    const [row]: { top: number; active: number }[] = await dataSource.query(
      `SELECT count(*)::int AS top, count(*) FILTER (WHERE is_active)::int AS active
       FROM categories WHERE parent_id IS NULL`,
    );
    expect(row).toEqual({ top: 16, active: 16 });
  });

  it('keeps a subcategory inside its category (composite FK)', async () => {
    const [{ id: provider }]: { id: string }[] = await dataSource.query(
      `INSERT INTO provider_profiles (slug, type, display_name, city, member_since)
       VALUES ('fk-probe', 'INDIVIDUAL', 'FK probe', 'Cebu City', '2026-01-01') RETURNING id`,
    );
    const insert = (subcategory: string) =>
      dataSource.query(
        `INSERT INTO listings (provider_id, category_id, subcategory_id, slug, title, description, price_day, city, area, latitude, longitude)
         VALUES ($1, 'a1000000-0000-4000-8000-000000000001', $2, $3, 'FK probe', 'x', 100, 'Cebu City', 'Lahug', 10.3, 123.9)`,
        [provider, subcategory, `fk-probe-${subcategory.slice(-2)}`],
      );
    try {
      // Sedan belongs to Cars and Vehicles: accepted.
      await expect(
        insert('a2000000-0000-4000-8000-000000000001'),
      ).resolves.toBeDefined();
      // Scooter belongs to Motorcycles: rejected.
      await expect(
        insert('a2000000-0000-4000-8000-000000000007'),
      ).rejects.toThrow(/listings_subcategory_in_category_fk/);
    } finally {
      await dataSource.query(`DELETE FROM listings WHERE provider_id = $1`, [
        provider,
      ]);
      await dataSource.query(`DELETE FROM provider_profiles WHERE id = $1`, [
        provider,
      ]);
    }
  });
});
