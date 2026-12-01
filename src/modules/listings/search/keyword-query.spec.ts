import { toPrefixTsQuery } from './keyword-query.js';

describe('toPrefixTsQuery', () => {
  it.each([
    ['honda', 'honda:*'],
    ['Toyota Vios', 'toyota:* & vios:*'],
    ['  toyota   toyota ', 'toyota:*'],
    ['MacBook Pro 14"', 'macbook:* & pro:* & 14:*'],
    ['bahay sa Cebú', 'bahay:* & sa:* & cebú:*'],
  ])('%j → %j', (input, expected) => {
    expect(toPrefixTsQuery(input)).toBe(expected);
  });

  it.each(["'; DROP TABLE listings; --", 'a & b | !c <-> (d)', ':* \\ : *'])(
    'neutralizes query syntax in %j',
    (input) => {
      const query = toPrefixTsQuery(input);
      // Only words, the prefix marker and AND remain — no operators, quotes or parentheses.
      expect(query ?? '').toMatch(
        /^([\p{L}\p{N}]+:\*)( & [\p{L}\p{N}]+:\*)*$|^$/u,
      );
    },
  );

  it('returns null when nothing searchable remains', () => {
    expect(toPrefixTsQuery('  !!! ')).toBeNull();
    expect(toPrefixTsQuery('')).toBeNull();
  });

  it('keeps at most 8 terms', () => {
    expect(toPrefixTsQuery('a b c d e f g h i j')?.split(' & ')).toHaveLength(
      8,
    );
  });
});
