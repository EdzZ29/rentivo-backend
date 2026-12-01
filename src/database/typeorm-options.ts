import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';
import type { AppConfig } from '../config/app-config.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';

export type PostgresOptions = Extract<DataSourceOptions, { type: 'postgres' }>;

/**
 * Connection options shared by the Nest app (DatabaseModule) and the TypeORM CLI
 * (data-source.ts), so both always talk to the same database the same way (research R2, R4).
 */
export function buildTypeOrmOptions(
  config: Pick<AppConfig, 'database'>,
): PostgresOptions {
  const db = config.database;
  return {
    type: 'postgres',
    host: db.host,
    port: db.port,
    database: db.name,
    username: db.user,
    password: db.password,
    ssl: db.ssl ? { rejectUnauthorized: true } : false,
    // Schema changes happen only through migrations, in every environment (constitution III).
    synchronize: false,
    // Migrations are a release step (`npm run migration:run`), never run at boot.
    migrationsRun: false,
    migrations: [join(import.meta.dirname, 'migrations', '*.js')],
    migrationsTableName: 'migrations',
    migrationsTransactionMode: 'all',
    namingStrategy: new SnakeNamingStrategy(),
    // UUID defaults use gen_random_uuid(); extensions are created by migrations only (InitPlatform).
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    poolSize: db.poolMax,
    extra: {
      max: db.poolMax,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    },
  };
}
