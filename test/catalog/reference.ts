import {
  DEMO_LISTINGS,
  type DemoListing,
  type PricingUnit,
} from '../../src/modules/demo-data/manifest/listings.js';
import { DEMO_PROVIDERS } from '../../src/modules/demo-data/manifest/providers.js';
import { DemoDataService } from '../../src/modules/demo-data/demo-data.service.js';

/**
 * Reference calculations over the demo manifest (SC-004): what the API must return, computed
 * independently of the SQL. The demo data is the only catalog data in the test database.
 */

const suspended = new Set(
  DEMO_PROVIDERS.filter((p) => p.status === 'SUSPENDED').map((p) => p.slug),
);
const verified = new Set(
  DEMO_PROVIDERS.filter((p) => p.verified).map((p) => p.slug),
);

export const isVerified = (listing: DemoListing) =>
  verified.has(listing.provider);

/** Publicly visible demo listings (FR-008). */
export const visible = (): DemoListing[] =>
  DEMO_LISTINGS.filter(
    (l) =>
      (l.status ?? 'PUBLISHED') === 'PUBLISHED' && !suspended.has(l.provider),
  );

export const hidden = (): DemoListing[] =>
  DEMO_LISTINGS.filter((l) => !visible().includes(l));

export const idOf = (listing: DemoListing) =>
  DemoDataService.listingId(listing.key);

/** Unit price as the API compares it ("any" = day, hour, week, month). */
export function priceOf(
  listing: DemoListing,
  unit: PricingUnit | 'any',
): string | undefined {
  if (unit !== 'any') return listing.prices[unit];
  return (
    listing.prices.day ??
    listing.prices.hour ??
    listing.prices.week ??
    listing.prices.month
  );
}

export const pesos = (amount: string) => Math.floor(Number(amount));

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) *
      Math.cos(rad(lat2)) *
      Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.sqrt(a));
}

export const sortedIds = (listings: DemoListing[]) => listings.map(idOf).sort();
