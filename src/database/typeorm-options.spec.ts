import { AppConfig } from '../config/app-config.js';
import { SnakeNamingStrategy } from './snake-naming.strategy.js';
import { buildTypeOrmOptions } from './typeorm-options.js';

const config = (overrides: Record<string, string> = {}) =>
  AppConfig.fromEnvironment({
    DATABASE_HOST: 'db.internal',
    DATABASE_NAME: 'rentivo',
    DATABASE_USER: 'rentivo',
    DATABASE_PASSWORD: 'pw',
    JWT_SECRET: 'a',
    JWT_REFRESH_SECRET: 'b',
    ...overrides,
  });

describe('buildTypeOrmOptions', () => {
  it.each(['development', 'test'])(
    'never synchronizes or auto-runs migrations (%s)',
    (env) => {
      const options = buildTypeOrmOptions(config({ NODE_ENV: env }));
      expect(options.synchronize).toBe(false);
      expect(options.migrationsRun).toBe(false);
    },
  );

  it('never synchronizes in production either', () => {
    const options = buildTypeOrmOptions(
      config({
        NODE_ENV: 'production',
        JWT_SECRET: 'x'.repeat(40),
        JWT_REFRESH_SECRET: 'y'.repeat(40),
      }),
    );
    expect(options.synchronize).toBe(false);
  });

  it('connects with the configured location, port 3000 by default, and credentials', () => {
    const options = buildTypeOrmOptions(config());
    expect(options).toMatchObject({
      type: 'postgres',
      host: 'db.internal',
      port: 3000,
      database: 'rentivo',
      username: 'rentivo',
      password: 'pw',
      ssl: false,
    });
  });

  it('bounds the connection pool from configuration', () => {
    const options = buildTypeOrmOptions(config({ DATABASE_POOL_MAX: '25' }));
    expect(options.extra).toMatchObject({ max: 25 });
    expect(options.poolSize).toBe(25);
  });

  it('uses the snake_case naming strategy', () => {
    expect(buildTypeOrmOptions(config()).namingStrategy).toBeInstanceOf(
      SnakeNamingStrategy,
    );
  });

  it('loads compiled JavaScript migrations from the database folder', () => {
    const [glob] = buildTypeOrmOptions(config()).migrations as string[];
    expect(glob.replace(/\\/g, '/')).toMatch(/\/database\/migrations\/\*\.js$/);
  });

  it('enables TLS without disabling certificate checks when DATABASE_SSL is true', () => {
    expect(buildTypeOrmOptions(config({ DATABASE_SSL: 'true' })).ssl).toEqual({
      rejectUnauthorized: true,
    });
  });
});
