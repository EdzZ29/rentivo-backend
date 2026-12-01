import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:net';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const main = join(root, 'dist', 'main.js');

interface RunResult {
  code: number | null;
  stderr: string;
  stdout: string;
}

/** Starts the compiled API with exactly the given environment and waits for it to exit. */
function runApi(
  env: Record<string, string | undefined>,
  timeoutMs = 20_000,
): Promise<RunResult> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [main], {
      cwd: root,
      env: {
        PATH: process.env.PATH,
        SYSTEMROOT: process.env.SYSTEMROOT,
        ...env,
      } as NodeJS.ProcessEnv,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    const timer = setTimeout(() => {
      child.kill();
      reject(
        new Error(`API did not exit within ${timeoutMs} ms. stdout: ${stdout}`),
      );
    }, timeoutMs);
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolvePromise({ code, stderr, stdout });
    });
  });
}

const testEnv = (): Record<string, string | undefined> => ({
  NODE_ENV: 'test',
  DATABASE_HOST: process.env.DATABASE_HOST,
  DATABASE_PORT: process.env.DATABASE_PORT,
  DATABASE_NAME: process.env.DATABASE_NAME,
  DATABASE_USER: process.env.DATABASE_USER,
  DATABASE_PASSWORD: process.env.DATABASE_PASSWORD,
  DATABASE_CONNECT_RETRIES: '1',
  DATABASE_CONNECT_RETRY_DELAY_MS: '200',
  JWT_SECRET: 'startup-access-secret-value',
  JWT_REFRESH_SECRET: 'startup-refresh-secret-value',
  LOG_LEVEL: 'error',
});

const secretsOf = (env: Record<string, string | undefined>) =>
  [env.DATABASE_PASSWORD, env.JWT_SECRET, env.JWT_REFRESH_SECRET].filter(
    (value): value is string => Boolean(value),
  );

describe('API startup (compiled main.js)', () => {
  it('refuses to start without DATABASE_PASSWORD and names it', async () => {
    const env = { ...testEnv(), DATABASE_PASSWORD: undefined };
    const result = await runApi(env);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('DATABASE_PASSWORD');
    for (const secret of secretsOf(env))
      expect(result.stderr).not.toContain(secret);
  });

  it('refuses a non-numeric PORT and names it', async () => {
    const env = { ...testEnv(), PORT: 'abc' };
    const result = await runApi(env);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('PORT');
    for (const secret of secretsOf(env))
      expect(result.stderr).not.toContain(secret);
  });

  it('refuses placeholder token secrets in production and names the key', async () => {
    const env = {
      ...testEnv(),
      NODE_ENV: 'production',
      JWT_SECRET: 'change_me',
      JWT_REFRESH_SECRET: 'r'.repeat(40),
    };
    const result = await runApi(env);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('JWT_SECRET');
    for (const secret of secretsOf(env))
      expect(result.stderr).not.toContain(secret);
  });

  it('exits with a readable message when the database is unreachable', async () => {
    const env = { ...testEnv(), DATABASE_PORT: '1' };
    const result = await runApi(env);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('database is unreachable');
    for (const secret of secretsOf(env))
      expect(result.stderr).not.toContain(secret);
  });

  describe('when the port is already in use', () => {
    let blocker: Server;
    let port: number;

    beforeAll(async () => {
      blocker = createServer();
      await new Promise<void>((done) => blocker.listen(0, done));
      port = (blocker.address() as { port: number }).port;
    });

    afterAll(async () => {
      await new Promise<void>((done) => blocker.close(() => done()));
    });

    it('exits non-zero and says the port is in use', async () => {
      const env = { ...testEnv(), PORT: String(port) };
      const result = await runApi(env);
      expect(result.code).not.toBe(0);
      expect(result.stderr).toContain(`port ${port} is already in use`);
      for (const secret of secretsOf(env))
        expect(result.stderr).not.toContain(secret);
    });
  });
});
