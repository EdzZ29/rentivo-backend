#!/usr/bin/env node
// Demo data wrapper (research R12): builds, then runs the compiled CLI.
// Usage: node scripts/demo-data.mjs <seed|reset|accounts> [--force-production] [--skip-build]
//   npm run demo:seed            npm run demo:reset            npm run demo:accounts
// Environment is read from .env (or the file named by ENV_FILE).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const command = args[0];
if (!['seed', 'reset', 'accounts'].includes(command)) {
  console.error(
    'Usage: node scripts/demo-data.mjs <seed|reset|accounts> [--force-production] [--skip-build]',
  );
  process.exit(1);
}

const run = (cmd, cmdArgs) => {
  const result = spawnSync(cmd, cmdArgs, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

if (!args.includes('--skip-build')) {
  run(process.execPath, [
    join(root, 'node_modules', '@nestjs', 'cli', 'bin', 'nest.js'),
    'build',
  ]);
}

const envFile = process.env.ENV_FILE ?? '.env';
const envPath = isAbsolute(envFile) ? envFile : join(root, envFile);
const nodeArgs = existsSync(envPath) ? [`--env-file=${envPath}`] : [];
const forwarded = args.slice(1).filter((arg) => arg !== '--skip-build');
run(process.execPath, [
  ...nodeArgs,
  join(root, 'dist', 'modules', 'demo-data', 'demo-data.cli.js'),
  command,
  ...forwarded,
]);
