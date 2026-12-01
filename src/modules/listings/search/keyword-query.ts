const MAX_TERMS = 8;

/**
 * Turns free text into a safe prefix tsquery for the `simple` configuration (research R4):
 * only letters and digits survive, every term gets prefix matching, terms are ANDed.
 * "Toyota Vios" → "toyota:* & vios:*". Returns null when nothing searchable remains.
 * The result is always passed as a bound parameter to to_tsquery — never concatenated into SQL.
 */
export function toPrefixTsQuery(text: string): string | null {
  const terms = [
    ...new Set(
      text
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean),
    ),
  ].slice(0, MAX_TERMS);
  return terms.length > 0 ? terms.map((term) => `${term}:*`).join(' & ') : null;
}
