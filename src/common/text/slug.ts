import { createHash, randomBytes } from 'node:crypto';

const MAX_BASE_LENGTH = 120;

/** "Toyota Vios 1.3 XLE" → "toyota-vios-1-3-xle"; accents removed, never empty. */
export function toKebab(value: string, maxLength = MAX_BASE_LENGTH): string {
  const kebab = value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/, '');
  return kebab || 'item';
}

const toBase36 = (bytes: Buffer, length: number): string =>
  BigInt(`0x${bytes.toString('hex')}`)
    .toString(36)
    .padStart(length, '0')
    .slice(-length);

/**
 * Listing slug = kebab(title) + "-" + 6 base36 chars (research R9), so equal titles never collide
 * and no slug can equal a reserved route word (`featured`, `recommended`, …). Pass `seed` for a
 * deterministic suffix (demo data); otherwise it is random.
 */
export function listingSlug(title: string, seed?: string): string {
  const bytes = seed
    ? createHash('sha256').update(seed).digest().subarray(0, 8)
    : randomBytes(8);
  return `${toKebab(title)}-${toBase36(bytes, 6)}`;
}

/** RFC 4122 version-5 UUID (SHA-1 of namespace + name): stable ids for seeded records. */
export function uuidV5(name: string, namespace: string): string {
  const ns = Buffer.from(namespace.replace(/-/g, ''), 'hex');
  if (ns.length !== 16) throw new Error('namespace must be a UUID');
  const hash = createHash('sha1')
    .update(Buffer.concat([ns, Buffer.from(name, 'utf8')]))
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
