import {
  AttributeType,
  type CategoryAttribute,
} from '../categories/entities/category-attribute.entity.js';
import type { Category } from '../categories/entities/category.entity.js';
import {
  ProviderStatus,
  ProviderType,
  type ProviderProfile,
} from '../providers/entities/provider-profile.entity.js';
import { ListingStatus, type Listing } from './entities/listing.entity.js';
import {
  buildSubtitle,
  pickPrice,
  toListingCard,
} from './listing-card.mapper.js';

const config = {
  media: { root: '/srv', publicBaseUrl: 'http://localhost:4000' },
};

const attr = (partial: Partial<CategoryAttribute>): CategoryAttribute =>
  ({
    unit: null,
    options: null,
    isFilterable: false,
    showOnCard: true,
    sortOrder: 0,
    ...partial,
  }) as CategoryAttribute;

const definitions = [
  attr({
    key: 'year',
    label: 'Year',
    type: AttributeType.NUMBER,
    sortOrder: 10,
  }),
  attr({
    key: 'transmission',
    label: 'Transmission',
    type: AttributeType.SINGLE_SELECT,
    sortOrder: 20,
    options: [{ value: 'automatic', label: 'Automatic' }],
  }),
  attr({
    key: 'seats',
    label: 'Seats',
    type: AttributeType.NUMBER,
    unit: 'seats',
    sortOrder: 30,
  }),
  attr({
    key: 'withDriver',
    label: 'Driver available',
    type: AttributeType.BOOLEAN,
    sortOrder: 40,
  }),
  attr({
    key: 'fuel',
    label: 'Fuel',
    type: AttributeType.SINGLE_SELECT,
    sortOrder: 50,
    showOnCard: false,
    options: [{ value: 'diesel', label: 'Diesel' }],
  }),
];

const listing = (overrides: Partial<Listing> = {}): Listing =>
  ({
    id: '11111111-1111-4111-8111-111111111111',
    slug: 'toyota-vios-abc123',
    title: 'Toyota Vios',
    attributes: {
      year: 2022,
      transmission: 'automatic',
      seats: 5,
      withDriver: false,
      fuel: 'diesel',
    },
    priceHour: '250.00',
    priceDay: '1800.00',
    priceWeek: null,
    priceMonth: null,
    currency: 'PHP',
    city: 'Cebu City',
    area: 'Banilad',
    latitude: 10.341634,
    longitude: 123.913789,
    status: ListingStatus.PUBLISHED,
    isFeatured: true,
    unitsAvailable: 1,
    isAvailableNow: true,
    ratingAvg: 4.7,
    reviewCount: 109,
    category: {
      id: 'c1',
      slug: 'cars-and-vehicles',
      name: 'Cars and Vehicles',
      iconKey: 'car',
    } as Category,
    provider: {
      id: 'p1',
      slug: 'cebu-wheels',
      displayName: 'Cebu Wheels',
      type: ProviderType.BUSINESS,
      isVerified: true,
      status: ProviderStatus.ACTIVE,
      avatarPath: null,
    } as ProviderProfile,
    images: [
      {
        path: 'demo/cars/toyota-vios.webp',
        altText: null,
        width: 1200,
        height: 750,
        position: 0,
      },
    ],
    ...overrides,
  }) as Listing;

describe('buildSubtitle', () => {
  it('joins card attributes in order with labels and units; true booleans show their label', () => {
    expect(buildSubtitle(listing().attributes, definitions)).toBe(
      '2022 · Automatic · 5 seats',
    );
    expect(
      buildSubtitle({ ...listing().attributes, withDriver: true }, definitions),
    ).toBe('2022 · Automatic · 5 seats · Driver available');
  });

  it('skips missing values', () => {
    expect(buildSubtitle({ seats: 7 }, definitions)).toBe('7 seats');
  });
});

describe('pickPrice', () => {
  it('uses the requested unit', () => {
    expect(pickPrice(listing(), 'hour')).toEqual({
      unit: 'HOUR',
      price: { amount: '250.00', currency: 'PHP' },
    });
  });

  it('falls back day → hour → week → month for "any"', () => {
    expect(pickPrice(listing(), 'any')?.unit).toBe('DAY');
    expect(pickPrice(listing({ priceDay: null }), 'any')?.unit).toBe('HOUR');
    expect(
      pickPrice(
        listing({ priceDay: null, priceHour: null, priceMonth: '6500.00' }),
        'any',
      ),
    ).toEqual({
      unit: 'MONTH',
      price: { amount: '6500.00', currency: 'PHP' },
    });
  });

  it('returns null when the unit is not offered', () => {
    expect(pickPrice(listing(), 'month')).toBeNull();
  });
});

describe('toListingCard', () => {
  it('maps the public card shape', () => {
    const card = toListingCard(listing(), {
      unit: 'any',
      distanceMeters: 1234.4,
      definitions,
      config,
    });
    expect(card).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      slug: 'toyota-vios-abc123',
      title: 'Toyota Vios',
      subtitle: '2022 · Automatic · 5 seats',
      category: {
        id: 'c1',
        slug: 'cars-and-vehicles',
        name: 'Cars and Vehicles',
        iconKey: 'car',
      },
      image: {
        url: 'http://localhost:4000/media/demo/cars/toyota-vios.webp',
        alt: 'Toyota Vios',
        width: 1200,
        height: 750,
      },
      price: { unit: 'DAY', price: { amount: '1800.00', currency: 'PHP' } },
      rating: 4.7,
      reviewCount: 109,
      distanceMeters: 1230,
      city: 'Cebu City',
      area: 'Banilad',
      location: { lat: 10.342, lng: 123.914 },
      provider: {
        id: 'p1',
        slug: 'cebu-wheels',
        displayName: 'Cebu Wheels',
        type: 'BUSINESS',
        verified: true,
        avatarUrl: null,
      },
      badges: ['FEATURED', 'LAST_UNIT', 'AVAILABLE_NOW'],
    });
  });

  it('never exposes exact coordinates', () => {
    const card = toListingCard(listing(), {
      unit: 'any',
      distanceMeters: null,
      definitions,
      config,
    });
    expect(JSON.stringify(card)).not.toContain('10.341634');
    expect(card.distanceMeters).toBeNull();
  });
});
