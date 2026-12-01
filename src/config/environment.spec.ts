import { validate } from './environment.js';

const valid = (): Record<string, string> => ({
  DATABASE_HOST: 'localhost',
  DATABASE_NAME: 'rentivo',
  DATABASE_USER: 'rentivo',
  DATABASE_PASSWORD: 'db-secret-value',
  JWT_SECRET: 'jwt-secret-value',
  JWT_REFRESH_SECRET: 'jwt-refresh-secret-value',
});

const errorOf = (env: Record<string, string | undefined>): string => {
  try {
    validate(env);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('expected validation to fail');
};

describe('environment validation', () => {
  it('accepts a minimal valid environment and applies defaults', () => {
    const env = validate(valid());
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.DATABASE_PORT).toBe(3000);
    expect(env.DATABASE_POOL_MAX).toBe(10);
    expect(env.DATABASE_SSL).toBe(false);
    expect(env.FRONTEND_URL).toBe('http://localhost:3001');
    expect(env.JWT_EXPIRES_IN).toBe('15m');
    expect(env.JWT_REFRESH_EXPIRES_IN).toBe('7d');
    expect(env.THROTTLE_TTL_MS).toBe(60000);
    expect(env.THROTTLE_LIMIT).toBe(100);
    expect(env.BODY_LIMIT).toBe('1mb');
    expect(env.SHUTDOWN_GRACE_MS).toBe(1000);
    expect(env.PUBLIC_BASE_URL).toBe('http://localhost:4000');
    expect(env.MEDIA_ROOT).toBe('storage/public');
  });

  it.each([
    'DATABASE_HOST',
    'DATABASE_NAME',
    'DATABASE_USER',
    'DATABASE_PASSWORD',
    'JWT_SECRET',
    'JWT_REFRESH_SECRET',
  ])('rejects a missing %s and names it', (key) => {
    const env: Record<string, string | undefined> = valid();
    delete env[key];
    expect(errorOf(env)).toContain(key);
  });

  it('treats an empty value as missing', () => {
    expect(errorOf({ ...valid(), DATABASE_PASSWORD: '' })).toContain(
      'DATABASE_PASSWORD',
    );
  });

  it.each([
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['DATABASE_PORT', '3.5'],
    ['DATABASE_SSL', 'maybe'],
    ['FRONTEND_URL', 'not a url'],
    ['CORS_ORIGINS', 'http://localhost:3001,*'],
    ['CORS_ORIGINS', 'ftp://files.example.com'],
    ['JWT_EXPIRES_IN', '15 minutes'],
    ['BODY_LIMIT', '1gb'],
    ['NODE_ENV', 'staging'],
    ['LOG_FORMAT', 'xml'],
    ['THROTTLE_LIMIT', '0'],
    ['PUBLIC_BASE_URL', 'api.rentivo.app'],
  ])('rejects malformed %s=%s', (key, value) => {
    expect(errorOf({ ...valid(), [key]: value })).toContain(key);
  });

  it('lists every invalid key in one error', () => {
    const message = errorOf({
      ...valid(),
      PORT: 'abc',
      DATABASE_HOST: undefined,
    });
    expect(message).toContain('PORT');
    expect(message).toContain('DATABASE_HOST');
  });

  it('never includes secret values in the error message', () => {
    const message = errorOf({
      ...valid(),
      PORT: 'abc',
      NODE_ENV: 'production',
      JWT_SECRET: 'short',
    });
    for (const secret of [
      'db-secret-value',
      'short',
      'jwt-refresh-secret-value',
    ]) {
      expect(message).not.toContain(secret);
    }
  });

  it('parses booleans strictly', () => {
    expect(validate({ ...valid(), DATABASE_SSL: 'true' }).DATABASE_SSL).toBe(
      true,
    );
    expect(validate({ ...valid(), DATABASE_SSL: 'false' }).DATABASE_SSL).toBe(
      false,
    );
    expect(validate({ ...valid(), SWAGGER_ENABLED: '0' }).SWAGGER_ENABLED).toBe(
      false,
    );
  });

  it('accepts a list of CORS origins', () => {
    const env = validate({
      ...valid(),
      CORS_ORIGINS: 'http://localhost:3001, https://rentivo.app',
    });
    expect(env.CORS_ORIGINS).toBe('http://localhost:3001, https://rentivo.app');
  });

  describe('production rules', () => {
    const strong = 'x'.repeat(40);
    const prod = () => ({
      ...valid(),
      NODE_ENV: 'production',
      JWT_SECRET: strong,
      JWT_REFRESH_SECRET: 'y'.repeat(40),
    });

    it('accepts strong, distinct secrets', () => {
      expect(validate(prod()).NODE_ENV).toBe('production');
    });

    it('rejects the change_me placeholder', () => {
      expect(errorOf({ ...prod(), JWT_SECRET: 'change_me' })).toContain(
        'JWT_SECRET',
      );
    });

    it('rejects secrets shorter than 32 characters', () => {
      expect(errorOf({ ...prod(), JWT_REFRESH_SECRET: 'too-short' })).toContain(
        'JWT_REFRESH_SECRET',
      );
    });

    it('rejects identical access and refresh secrets', () => {
      expect(errorOf({ ...prod(), JWT_REFRESH_SECRET: strong })).toContain(
        'JWT_REFRESH_SECRET',
      );
    });

    it('does not apply these rules outside production', () => {
      expect(validate({ ...valid(), JWT_SECRET: 'change_me' }).JWT_SECRET).toBe(
        'change_me',
      );
    });
  });
});
