import { createHmac, timingSafeEqual } from 'node:crypto';

/** Claims of a Rentivo access token. Roles are never put in the token (read from the DB per request). */
export interface AccessTokenClaims {
  sub: string;
  iat: number;
  exp: number;
  typ: 'access';
}

const HEADER = Buffer.from(
  JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
).toString('base64url');

const sign = (input: string, secret: string) =>
  createHmac('sha256', secret).update(input).digest();

/** Parses `15m`, `7d`, `30s`, `2h` into milliseconds. */
export function durationToMs(value: string): number {
  const match = /^(\d+)([smhd])$/.exec(value);
  if (!match) throw new Error(`Invalid duration "${value}"`);
  const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[
    match[2] as 's' | 'm' | 'h' | 'd'
  ];
  return Number(match[1]) * unit;
}

/** Signs an HS256 JWT access token for `userId`, valid for `ttlMs`. */
export function signAccessToken(
  userId: string,
  secret: string,
  ttlMs: number,
  now = Date.now(),
): string {
  const iat = Math.floor(now / 1000);
  const claims: AccessTokenClaims = {
    sub: userId,
    iat,
    exp: iat + Math.floor(ttlMs / 1000),
    typ: 'access',
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = sign(`${HEADER}.${payload}`, secret).toString('base64url');
  return `${HEADER}.${payload}.${signature}`;
}

/**
 * Verifies an access token: exact HS256 header, constant-time signature check, `typ` and expiry.
 * Returns the claims, or null for anything malformed, forged or expired.
 */
export function verifyAccessToken(
  token: string,
  secret: string,
  now = Date.now(),
): AccessTokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  if (header !== HEADER) return null;

  const expected = sign(`${header}.${payload}`, secret);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return null;

  let claims: Partial<AccessTokenClaims>;
  try {
    claims = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as Partial<AccessTokenClaims>;
  } catch {
    return null;
  }
  if (
    claims.typ !== 'access' ||
    typeof claims.sub !== 'string' ||
    typeof claims.exp !== 'number'
  )
    return null;
  if (claims.exp * 1000 <= now) return null;
  return claims as AccessTokenClaims;
}
