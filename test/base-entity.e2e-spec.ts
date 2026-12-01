import type { NestExpressApplication } from '@nestjs/platform-express';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, type Repository } from 'typeorm';
import { createTestApp } from './setup/create-test-app.js';
import { PROBE_RECORD_DDL, ProbeRecord } from './setup/probe-record.entity.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('standard record fields and money column (US4, FR-009)', () => {
  let app: NestExpressApplication;
  let dataSource: DataSource;
  let records: Repository<ProbeRecord>;

  beforeAll(async () => {
    app = await createTestApp({
      extra: { imports: [TypeOrmModule.forFeature([ProbeRecord])] },
    });
    dataSource = app.get(DataSource);
    await dataSource.query(PROBE_RECORD_DDL);
    records = dataSource.getRepository(ProbeRecord);
  });

  afterAll(async () => {
    await dataSource.query('DROP SCHEMA IF EXISTS e2e_probe CASCADE');
    await app.close();
  });

  it('maps camelCase properties to snake_case columns', () => {
    const columns = dataSource
      .getMetadata(ProbeRecord)
      .columns.map((column) => column.databaseName);
    expect(columns).toEqual(
      expect.arrayContaining([
        'id',
        'created_at',
        'updated_at',
        'deleted_at',
        'display_name',
        'price_amount',
      ]),
    );
  });

  it('generates a UUID id and UTC timestamps on insert', async () => {
    const saved = await records.save(
      records.create({ displayName: 'Camera', priceAmount: '1250.5' }),
    );
    expect(saved.id).toMatch(UUID);
    expect(saved.createdAt).toBeInstanceOf(Date);
    expect(saved.updatedAt).toBeInstanceOf(Date);
    expect(Math.abs(saved.createdAt.getTime() - Date.now())).toBeLessThan(
      60_000,
    );
    expect(saved.deletedAt ?? null).toBeNull();

    const [{ zone }] = await dataSource.query(
      `SELECT pg_typeof(created_at)::text AS zone FROM e2e_probe.probe_records WHERE id = $1`,
      [saved.id],
    );
    expect(zone).toBe('timestamp with time zone');
  });

  it('round-trips money as an exact two-decimal string', async () => {
    const saved = await records.save(
      records.create({ displayName: 'Tent', priceAmount: '999999999999.99' }),
    );
    const loaded = await records.findOneByOrFail({ id: saved.id });
    expect(loaded.priceAmount).toBe('999999999999.99');

    const small = await records.save(
      records.create({ displayName: 'Rope', priceAmount: '0.1' }),
    );
    expect((await records.findOneByOrFail({ id: small.id })).priceAmount).toBe(
      '0.10',
    );
  });

  it('rejects a malformed money value before it reaches the database', async () => {
    await expect(
      records.save(
        records.create({ displayName: 'Bad', priceAmount: '1.234' }),
      ),
    ).rejects.toThrow();
  });

  it('moves updatedAt forward on update', async () => {
    const saved = await records.save(
      records.create({ displayName: 'Bike', priceAmount: '300' }),
    );
    await new Promise((done) => setTimeout(done, 20));
    await records.update({ id: saved.id }, { displayName: 'Mountain bike' });
    const updated = await records.findOneByOrFail({ id: saved.id });
    expect(updated.updatedAt.getTime()).toBeGreaterThan(
      saved.updatedAt.getTime(),
    );
    expect(updated.createdAt.getTime()).toBe(saved.createdAt.getTime());
  });

  it('soft-deletes: sets deletedAt and hides the row from find', async () => {
    const saved = await records.save(
      records.create({ displayName: 'Kayak', priceAmount: '800' }),
    );
    await records.softDelete({ id: saved.id });

    expect(await records.findOneBy({ id: saved.id })).toBeNull();
    const withDeleted = await records.findOne({
      where: { id: saved.id },
      withDeleted: true,
    });
    expect(withDeleted?.deletedAt).toBeInstanceOf(Date);
    const [{ count }] = await dataSource.query(
      'SELECT count(*)::int AS count FROM e2e_probe.probe_records WHERE id = $1',
      [saved.id],
    );
    expect(count).toBe(1); // still physically present
  });
});
