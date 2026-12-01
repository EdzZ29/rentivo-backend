#!/usr/bin/env node
// Cross-platform wrapper around the TypeORM migration CLI (research R4).
// Usage: node scripts/migration.mjs <generate|create|run|revert|show> [Name]
//   npm run migration:create -- InitPlatform
//   npm run migration:run
// Environment is read from .env (or the file named by ENV_FILE, e.g. ENV_FILE=.env.test).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const commands = new Set(['generate', 'create', 'run', 'revert', 'show']);
const [command, name] = process.argv.slice(2);

const usage = () => {
  console.error(
    'Usage: node scripts/migration.mjs <generate|create|run|revert|show> [Name]',
  );
  console.error(
    '  generate and create require a PascalCase migration name, e.g. AddListings',
  );
  process.exit(1);
};

if (!commands.has(command)) usage();
if (
  (command === 'generate' || command === 'create') &&
  !/^[A-Z][A-Za-z0-9]*$/.test(name ?? '')
) {
  usage();
}

const run = (cmd, args) => {
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

const cli = join(root, 'node_modules', 'typeorm', 'cli.js');
const envFile = process.env.ENV_FILE ?? '.env';
const envPath = isAbsolute(envFile) ? envFile : join(root, envFile);
const nodeArgs = existsSync(envPath) ? [`--env-file=${envPath}`] : [];
const dataSource = join('dist', 'database', 'data-source.js');
const target = name ? join('src', 'database', 'migrations', name) : undefined;

if (command !== 'create') {
  // Migrations and entities run from the compiled output, so build first.
  run(process.execPath, [
    join(root, 'node_modules', '@nestjs', 'cli', 'bin', 'nest.js'),
    'build',
  ]);
}

const args =
  command === 'create'
    ? ['migration:create', target]
    : command === 'generate'
      ? ['migration:generate', '-d', dataSource, '--pretty', target]
      : [`migration:${command}`, '-d', dataSource];

run(process.execPath, [...nodeArgs, cli, ...args]);
