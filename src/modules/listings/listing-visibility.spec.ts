import type { SelectQueryBuilder } from 'typeorm';
import { applyPublicVisibility } from './listing-visibility.js';

function recorder() {
  const calls: { method: string; args: unknown[] }[] = [];
  const qb = {} as Record<string, (...args: unknown[]) => unknown>;
  for (const method of ['innerJoin', 'innerJoinAndSelect', 'andWhere']) {
    qb[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return qb;
    };
  }
  return { qb: qb as unknown as SelectQueryBuilder<object>, calls };
}

describe('applyPublicVisibility', () => {
  it('requires a published, non-deleted listing in an active category of an active provider', () => {
    const { qb, calls } = recorder();
    applyPublicVisibility(qb);
    expect(calls).toEqual([
      {
        method: 'innerJoinAndSelect',
        args: ['listing.category', 'category', 'category.isActive = true'],
      },
      {
        method: 'innerJoinAndSelect',
        args: [
          'listing.provider',
          'provider',
          'provider.status = :visibilityProviderStatus',
          { visibilityProviderStatus: 'ACTIVE' },
        ],
      },
      {
        method: 'andWhere',
        args: [
          'listing.status = :visibilityListingStatus',
          { visibilityListingStatus: 'PUBLISHED' },
        ],
      },
      { method: 'andWhere', args: ['listing.deletedAt IS NULL'] },
    ]);
  });

  it('joins without selecting when asked (counts, facets)', () => {
    const { qb, calls } = recorder();
    applyPublicVisibility(qb, { select: false });
    expect(calls.filter((call) => call.method === 'innerJoin')).toHaveLength(2);
    expect(calls.some((call) => call.method === 'innerJoinAndSelect')).toBe(
      false,
    );
  });

  it('supports custom aliases', () => {
    const { qb, calls } = recorder();
    applyPublicVisibility(qb, {
      aliases: { listing: 'l', category: 'c', provider: 'p' },
    });
    expect(calls[0].args.slice(0, 2)).toEqual(['l.category', 'c']);
    expect(calls[3].args[0]).toBe('l.deletedAt IS NULL');
  });
});
