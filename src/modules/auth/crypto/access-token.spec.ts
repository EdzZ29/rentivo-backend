import { createHmac } from 'node:crypto';
import {
  durationToMs,
  signAccessToken,
  verifyAccessToken,
} from './access-token.js';

const SECRET = 'test-secret-that-is-long-enough-123456';
const NOW = Date.UTC(2026, 10, 28, 12, 0, 0);

describe('access tokens', () => {
  it('round-trips the user id', () => {
    const token = signAccessToken('user-1', SECRET, 15 * 60_000, NOW);
    expect(verifyAccessToken(token, SECRET, NOW + 60_000)).toMatchObject({
      sub: 'user-1',
      typ: 'access',
    });
  });

  it('rejects an expired token', () => {
    const token = signAccessToken('user-1', SECRET, 60_000, NOW);
    expect(verifyAccessToken(token, SECRET, NOW + 60_000)).toBeNull();
  });

  it('rejects a token signed with another secret', () => {
    const token = signAccessToken(
      'user-1',
      'another-secret-entirely-000000000',
      60_000,
      NOW,
    );
    expect(verifyAccessToken(token, SECRET, NOW)).toBeNull();
  });

  it('rejects a tampered payload', () => {
    const [header, , signature] = signAccessToken(
      'user-1',
      SECRET,
      60_000,
      NOW,
    ).split('.');
    const forged = Buffer.from(
      JSON.stringify({
        sub: 'admin',
        iat: 0,
        exp: 9_999_999_999,
        typ: 'access',
      }),
    ).toString('base64url');
    expect(
      verifyAccessToken(`${header}.${forged}.${signature}`, SECRET, NOW),
    ).toBeNull();
  });

  it('rejects alg=none and other headers', () => {
    const header = Buffer.from(
      JSON.stringify({ alg: 'none', typ: 'JWT' }),
    ).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: 'u', iat: 0, exp: 9_999_999_999, typ: 'access' }),
    ).toString('base64url');
    const signature = createHmac('sha256', SECRET)
      .update(`${header}.${payload}`)
      .digest('base64url');
    expect(
      verifyAccessToken(`${header}.${payload}.${signature}`, SECRET, NOW),
    ).toBeNull();
    expect(verifyAccessToken(`${header}.${payload}.`, SECRET, NOW)).toBeNull();
    expect(verifyAccessToken('garbage', SECRET, NOW)).toBeNull();
  });

  it('parses durations', () => {
    expect(durationToMs('15m')).toBe(900_000);
    expect(durationToMs('7d')).toBe(604_800_000);
    expect(() => durationToMs('15')).toThrow();
  });
});
