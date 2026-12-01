import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { AppConfig } from '../config/app-config.js';
import { buildTypeOrmOptions } from './typeorm-options.js';

/**
 * Data source for the TypeORM CLI (`npm run migration:*`, see scripts/migration.mjs). It runs
 * from the compiled `dist/` output and uses the same validated configuration and options as the
 * app. Entities are discovered from the compiled module folders.
 */
const config = AppConfig.fromEnvironment();

export default new DataSource({
  ...buildTypeOrmOptions(config),
  entities: [join(import.meta.dirname, '..', 'modules', '**', '*.entity.js')],
});
