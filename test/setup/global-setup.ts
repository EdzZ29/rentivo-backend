import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');

/**
 * Runs once before the e2e suite: loads .env.test (or E2E_ENV_FILE, absolute or relative to the
 * project), builds the app, applies all migrations to the test database (research R20) and loads
 * the demo data every catalog test starts from (feature 002 T017). The test database must exist
 * (see quickstart.md).
 */
export default function setup(): void {
  const envFile = resolve(root, process.env.E2E_ENV_FILE ?? '.env.test');
  if (!existsSync(envFile)) {
    throw new Error(
      'Missing .env.test — copy .env.test.example and set the test database password.',
    );
  }
  process.loadEnvFile(envFile);
  const env = { ...process.env, ENV_FILE: envFile };
  const step = (script: string, args: string[], failure: string) => {
    const result = spawnSync(
      process.execPath,
      [join(root, 'scripts', script), ...args],
      {
        cwd: root,
        env,
        stdio: 'inherit',
      },
    );
    if (result.status !== 0) throw new Error(failure);
  };
  step(
    'migration.mjs',
    ['run'],
    'Building or migrating the test database failed.',
  );
  step(
    'demo-data.mjs',
    ['seed', '--skip-build'],
    'Loading demo data into the test database failed.',
  );
}
