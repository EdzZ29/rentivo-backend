import { ValidationProblemException } from '../../../common/errors/validation-problem.exception.js';
import { AttributeType } from '../../categories/entities/category-attribute.entity.js';
import {
  parseAttributeFilters,
  type FilterableAttribute,
} from './attribute-filters.js';

const definitions: FilterableAttribute[] = [
  {
    key: 'transmission',
    type: AttributeType.SINGLE_SELECT,
    isFilterable: true,
    options: [
      { value: 'automatic', label: 'Automatic' },
      { value: 'manual', label: 'Manual' },
    ],
  },
  {
    key: 'amenities',
    type: AttributeType.MULTI_SELECT,
    isFilterable: true,
    options: [
      { value: 'wifi', label: 'Wi-Fi' },
      { value: 'pool', label: 'Pool' },
    ],
  },
  {
    key: 'seats',
    type: AttributeType.NUMBER,
    isFilterable: true,
    options: null,
  },
  {
    key: 'withDriver',
    type: AttributeType.BOOLEAN,
    isFilterable: true,
    options: null,
  },
  {
    key: 'year',
    type: AttributeType.NUMBER,
    isFilterable: false,
    options: null,
  },
  {
    key: 'sensor',
    type: AttributeType.TEXT,
    isFilterable: false,
    options: null,
  },
];

const errorsOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ValidationProblemException);
    return (error as ValidationProblemException).errors;
  }
  throw new Error('expected a validation problem');
};

describe('parseAttributeFilters', () => {
  it('returns no filters for no input', () => {
    expect(parseAttributeFilters(undefined, definitions)).toEqual([]);
    expect(parseAttributeFilters({}, null)).toEqual([]);
  });

  it('parses single- and multi-select values (any of)', () => {
    expect(
      parseAttributeFilters(
        { transmission: 'automatic,manual', amenities: 'wifi' },
        definitions,
      ),
    ).toEqual([
      {
        kind: 'in',
        key: 'transmission',
        values: ['automatic', 'manual'],
        multi: false,
      },
      { kind: 'in', key: 'amenities', values: ['wifi'], multi: true },
    ]);
  });

  it.each([
    ['5..7', { min: 5, max: 7 }],
    ['..7', { min: undefined, max: 7 }],
    ['5..', { min: 5, max: undefined }],
    ['5', { min: 5, max: 5 }],
    ['1.5..2.5', { min: 1.5, max: 2.5 }],
  ])('parses number range %s', (raw, range) => {
    expect(parseAttributeFilters({ seats: raw }, definitions)).toEqual([
      { kind: 'range', key: 'seats', ...range },
    ]);
  });

  it('parses booleans strictly', () => {
    expect(parseAttributeFilters({ withDriver: 'true' }, definitions)).toEqual([
      { kind: 'bool', key: 'withDriver', value: true },
    ]);
    expect(
      errorsOf(() => parseAttributeFilters({ withDriver: 'yes' }, definitions)),
    ).toEqual([
      expect.objectContaining({
        field: 'attr.withDriver',
        code: 'INVALID_VALUE',
      }),
    ]);
  });

  it('requires a category', () => {
    expect(
      errorsOf(() =>
        parseAttributeFilters({ transmission: 'automatic' }, null),
      ),
    ).toEqual([
      expect.objectContaining({ field: 'attr', code: 'INVALID_COMBINATION' }),
    ]);
  });

  it.each(['color', 'year', 'sensor'])(
    'rejects unknown or non-filterable key %s',
    (key) => {
      expect(
        errorsOf(() => parseAttributeFilters({ [key]: '1' }, definitions)),
      ).toEqual([
        expect.objectContaining({
          field: `attr.${key}`,
          code: 'UNKNOWN_FIELD',
        }),
      ]);
    },
  );

  it.each([
    ['transmission', 'cvt'],
    ['transmission', ''],
    ['seats', '7..5'],
    ['seats', '..'],
    ['seats', 'abc'],
  ])('rejects invalid value %s=%s', (key, value) => {
    expect(
      errorsOf(() => parseAttributeFilters({ [key]: value }, definitions)),
    ).toEqual([
      expect.objectContaining({ field: `attr.${key}`, code: 'INVALID_VALUE' }),
    ]);
  });

  it('reports every invalid key at once', () => {
    expect(
      errorsOf(() =>
        parseAttributeFilters({ color: 'red', seats: 'x' }, definitions),
      ),
    ).toHaveLength(2);
  });
});
