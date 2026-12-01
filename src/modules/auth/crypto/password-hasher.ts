import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

const KEY_LENGTH = 64;
const SALT_BYTES = 16;
/** scrypt cost: N=2^15, r=8, p=1 (~32 MiB, tens of milliseconds). */
const DEFAULT_PARAMS = { N: 2 ** 15, r: 8, p: 1 } as const;
const MAX_PASSWORD_BYTES = 1024;

export interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

const derive = (password: string, salt: Buffer, params: ScryptParams) =>
  new Promise<Buffer>((resolve, reject) => {
    const options: ScryptOptions = {
      N: params.N,
      r: params.r,
      p: params.p,
      maxmem: 256 * params.N * params.r,
    };
    scrypt(
      password.normalize('NFKC'),
      salt,
      KEY_LENGTH,
      options,
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });

const encode = (params: ScryptParams, salt: Buffer, key: Buffer) =>
  `scrypt$${params.N}$${params.r}$${params.p}$${salt.toString('base64url')}$${key.toString('base64url')}`;

const decode = (stored: string) => {
  const [scheme, N, r, p, salt, key] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !key) return null;
  const params = { N: Number(N), r: Number(r), p: Number(p) };
  if (
    !Object.values(params).every(
      (value) => Number.isInteger(value) && value > 0,
    )
  )
    return null;
  return {
    params,
    salt: Buffer.from(salt, 'base64url'),
    key: Buffer.from(key, 'base64url'),
  };
};

/**
 * Password hashing with Node's scrypt (memory-hard, no extra dependency). Hashes are
 * self-describing (`scrypt$N$r$p$salt$key`) so the cost can be raised later (`needsRehash`).
 * Registered with `useValue` (tests pass a cheaper cost).
 */
export class PasswordHasher {
  private dummyHash?: Promise<string>;

  constructor(private readonly params: ScryptParams = DEFAULT_PARAMS) {}

  async hash(password: string): Promise<string> {
    if (
      password.length === 0 ||
      Buffer.byteLength(password) > MAX_PASSWORD_BYTES
    ) {
      throw new RangeError('Password length is out of range');
    }
    const salt = randomBytes(SALT_BYTES);
    return encode(this.params, salt, await derive(password, salt, this.params));
  }

  /**
   * True when `password` matches `stored`. With no stored hash (unknown account) it still runs a
   * full scrypt against a dummy hash, so the response time does not reveal which emails exist.
   */
  async verify(
    password: string,
    stored: string | null | undefined,
  ): Promise<boolean> {
    if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) return false;
    const decoded = decode(stored ?? (await this.dummy()));
    if (!decoded) return false;
    const key = await derive(password, decoded.salt, decoded.params);
    const matches =
      key.length === decoded.key.length && timingSafeEqual(key, decoded.key);
    return matches && stored != null;
  }

  needsRehash(stored: string): boolean {
    const decoded = decode(stored);
    return (
      !decoded ||
      decoded.params.N !== this.params.N ||
      decoded.params.r !== this.params.r ||
      decoded.params.p !== this.params.p
    );
  }

  private dummy(): Promise<string> {
    this.dummyHash ??= this.hash(randomBytes(16).toString('hex'));
    return this.dummyHash;
  }
}
