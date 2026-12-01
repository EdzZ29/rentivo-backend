import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  SearchListingsQueryDto,
  searchCombinationErrors,
} from './search-listings.query.dto.js';

const parse = (query: Record<string, unknown>) => {
  const dto = plainToInstance(SearchListingsQueryDto, query);
  const errors = validateSync(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
  });
  return { dto, fields: errors.map((error) => error.property) };
};

describe('SearchListingsQueryDto', () => {
  it('applies defaults', () => {
    const { dto, fields } = parse({});
    expect(fields).toEqual([]);
    expect(dto).toMatchObject({
      page: 1,
      pageSize: 20,
      unit: 'any',
      verifiedOnly: false,
      availableNow: false,
    });
  });

  it('converts query strings', () => {
    const { dto, fields } = parse({
      lat: '10.3157',
      lng: '123.8854',
      radiusKm: '5',
      minPrice: '1500',
      maxPrice: '3000',
      minRating: '4.5',
      verifiedOnly: 'true',
      availableNow: '1',
      unit: 'day',
      sort: '-price',
      attr: { seats: '5..7' },
    });
    expect(fields).toEqual([]);
    expect(dto).toMatchObject({
      lat: 10.3157,
      lng: 123.8854,
      radiusKm: 5,
      minPrice: 1500,
      maxPrice: 3000,
      minRating: 4.5,
      verifiedOnly: true,
      availableNow: true,
    });
  });

  it.each([
    [{ unit: 'year' }, 'unit'],
    [{ sort: 'title' }, 'sort'],
    [{ lat: '91' }, 'lat'],
    [{ lng: 'east' }, 'lng'],
    [{ radiusKm: '200' }, 'radiusKm'],
    [{ minPrice: '-1' }, 'minPrice'],
    [{ minPrice: '1.5' }, 'minPrice'],
    [{ minRating: '6' }, 'minRating'],
    [{ verifiedOnly: 'maybe' }, 'verifiedOnly'],
    [{ q: 'x'.repeat(101) }, 'q'],
    [{ q: { nested: 'x' } }, 'q'],
    [{ category: 'Cars And Vehicles' }, 'category'],
    [{ attr: 'transmission' }, 'attr'],
    [
      {
        attr: Object.fromEntries(
          Array.from({ length: 21 }, (_, i) => [`k${i}`, 'v']),
        ),
      },
      'attr',
    ],
    [{ pageSize: '101' }, 'pageSize'],
    [{ unknownParam: '1' }, 'unknownParam'],
  ])('rejects %o', (query, field) => {
    expect(parse(query).fields).toContain(field);
  });
});

describe('searchCombinationErrors', () => {
  const combo = (query: Record<string, unknown>) =>
    searchCombinationErrors(plainToInstance(SearchListingsQueryDto, query)).map(
      (error) => [error.field, error.code],
    );

  it('accepts consistent input', () => {
    expect(
      combo({
        lat: '10',
        lng: '123',
        radiusKm: '5',
        sort: 'distance',
        minPrice: '1',
        maxPrice: '2',
        category: 'cars-and-vehicles',
        subcategory: 'cars-suv',
      }),
    ).toEqual([]);
  });

  it.each([
    [{ minPrice: '500', maxPrice: '100' }, 'maxPrice'],
    [{ lat: '10' }, 'lng'],
    [{ lng: '123' }, 'lat'],
    [{ radiusKm: '5' }, 'radiusKm'],
    [{ sort: 'distance' }, 'sort'],
    [{ subcategory: 'cars-suv' }, 'subcategory'],
  ])('flags %o on %s', (query, field) => {
    expect(combo(query)).toContainEqual([field, 'INVALID_COMBINATION']);
  });
});
