import { SnakeNamingStrategy, toSnakeCase } from './snake-naming.strategy.js';

describe('toSnakeCase', () => {
  it.each([
    ['createdAt', 'created_at'],
    ['ListingImage', 'listing_image'],
    ['id', 'id'],
    ['userID', 'user_id'],
    ['HTMLContent', 'html_content'],
    ['pricePerDay2', 'price_per_day2'],
    ['already_snake', 'already_snake'],
  ])('%s → %s', (input, expected) => {
    expect(toSnakeCase(input)).toBe(expected);
  });
});

describe('SnakeNamingStrategy', () => {
  const strategy = new SnakeNamingStrategy();

  it('keeps an explicit table name unchanged', () => {
    expect(strategy.tableName('ListingImage', 'listing_images')).toBe(
      'listing_images',
    );
  });

  it('falls back to the snake_case class name', () => {
    expect(strategy.tableName('ListingImage', undefined)).toBe('listing_image');
  });

  it('converts property names to snake_case columns', () => {
    expect(strategy.columnName('createdAt', '', [])).toBe('created_at');
  });

  it('keeps an explicit column name unchanged', () => {
    expect(strategy.columnName('createdAt', 'made_at', [])).toBe('made_at');
  });

  it('prefixes embedded columns', () => {
    expect(strategy.columnName('city', '', ['address'])).toBe('address_city');
    expect(strategy.columnName('postalCode', '', ['billingAddress'])).toBe(
      'billing_address_postal_code',
    );
  });

  it('names relation keys <relation>_<referenced column>', () => {
    expect(strategy.joinColumnName('owner', 'id')).toBe('owner_id');
    expect(strategy.joinColumnName('primaryLocation', 'id')).toBe(
      'primary_location_id',
    );
  });

  it('names join tables <first>_<second property>', () => {
    expect(strategy.joinTableName('listings', 'tags', 'tags', 'listings')).toBe(
      'listings_tags',
    );
  });

  it('names join table columns <table>_<column>', () => {
    expect(strategy.joinTableColumnName('listings', 'id')).toBe('listings_id');
    expect(strategy.joinTableColumnName('listings', 'id', 'listingId')).toBe(
      'listings_listing_id',
    );
  });
});
