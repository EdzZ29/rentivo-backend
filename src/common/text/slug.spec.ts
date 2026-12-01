import { listingSlug, toKebab, uuidV5 } from './slug.js';

describe('toKebab', () => {
  it.each([
    ['Toyota Vios 1.3 XLE', 'toyota-vios-1-3-xle'],
    ['  Café — Ñiño & Co.  ', 'cafe-nino-co'],
    ['MacBook Pro 14" M3', 'macbook-pro-14-m3'],
    ['***', 'item'],
  ])('%s → %s', (input, expected) => {
    expect(toKebab(input)).toBe(expected);
  });

  it('limits the length without a trailing dash', () => {
    const slug = toKebab(`${'a'.repeat(119)} b`, 120);
    expect(slug.length).toBeLessThanOrEqual(120);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('listingSlug', () => {
  it('appends a 6-character base36 suffix', () => {
    expect(listingSlug('Toyota Vios')).toMatch(/^toyota-vios-[0-9a-z]{6}$/);
  });

  it('gives different slugs to equal titles', () => {
    expect(listingSlug('Kayak')).not.toBe(listingSlug('Kayak'));
  });

  it('is deterministic with a seed', () => {
    expect(listingSlug('Kayak', 'demo:kayak')).toBe(
      listingSlug('Kayak', 'demo:kayak'),
    );
    expect(listingSlug('Kayak', 'demo:kayak')).not.toBe(
      listingSlug('Kayak', 'demo:other'),
    );
  });

  it.each(['featured', 'recommended', 'recent', 'search'])(
    'can never equal the reserved word %s',
    (word) => {
      expect(listingSlug(word)).not.toBe(word);
    },
  );
});

describe('uuidV5', () => {
  const ns = '6ba7b810-9dad-11d1-80b4-00c04fd430c8'; // RFC 4122 DNS namespace

  it('matches the RFC 4122 reference value', () => {
    expect(uuidV5('python.org', ns)).toBe(
      '886313e1-3b8a-5372-9b90-0c9aee199e5d',
    );
  });

  it('is stable and version 5', () => {
    expect(uuidV5('a', ns)).toBe(uuidV5('a', ns));
    expect(uuidV5('a', ns)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
