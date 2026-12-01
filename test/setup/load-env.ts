import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Each e2e worker loads the test environment itself (globalSetup runs in a separate context).
const envFile = resolve(
  import.meta.dirname,
  '..',
  '..',
  process.env.E2E_ENV_FILE ?? '.env.test',
);
if (existsSync(envFile)) process.loadEnvFile(envFile);
