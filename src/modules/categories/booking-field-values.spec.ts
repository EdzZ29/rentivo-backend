import {
  displayBookingAnswer,
  validateBookingDetails,
  type BookingFieldDefinition,
} from './booking-field-values.js';
import { BookingFieldType } from './entities/category-booking-field.entity.js';

const field = (
  overrides: Partial<BookingFieldDefinition> &
    Pick<BookingFieldDefinition, 'key' | 'type'>,
): BookingFieldDefinition => ({
  label: overrides.key,
  isRequired: false,
  requiredWhen: null,
  options: null,
  min: null,
  max: null,
  ...overrides,
});

const gear = [
  field({
    key: 'handover',
    type: BookingFieldType.SELECT,
    isRequired: true,
    options: [
      { value: 'pickup', label: 'I’ll pick it up' },
      { value: 'delivery', label: 'Deliver it to me' },
    ],
  }),
  field({
    key: 'deliveryAddress',
    type: BookingFieldType.TEXT,
    requiredWhen: { key: 'handover', value: 'delivery' },
    max: 200,
  }),
];
const vehicle = [
  field({
    key: 'driverAge',
    type: BookingFieldType.NUMBER,
    isRequired: true,
    min: 18,
    max: 99,
  }),
  field({ key: 'arrivalTime', type: BookingFieldType.TIME }),
  field({ key: 'setupNeeded', type: BookingFieldType.BOOLEAN }),
];

const codes = (result: ReturnType<typeof validateBookingDetails>) =>
  result.errors.map((error) => `${error.field}:${error.code}`);

describe('validateBookingDetails', () => {
  it('keeps valid answers, trims text and drops empty ones', () => {
    const result = validateBookingDetails(
      { handover: 'delivery', deliveryAddress: '  12 Mango Ave, Cebu  ' },
      gear,
    );
    expect(result.errors).toEqual([]);
    expect(result.values).toEqual({
      handover: 'delivery',
      deliveryAddress: '12 Mango Ave, Cebu',
    });
    expect(
      validateBookingDetails({ handover: 'pickup', deliveryAddress: ' ' }, gear)
        .values,
    ).toEqual({ handover: 'pickup' });
  });

  it('requires fields, including conditional ones', () => {
    expect(codes(validateBookingDetails({}, gear))).toEqual([
      'details.handover:REQUIRED',
    ]);
    expect(
      codes(validateBookingDetails({ handover: 'delivery' }, gear)),
    ).toEqual(['details.deliveryAddress:REQUIRED']);
  });

  it('checks types, options, bounds and unknown keys', () => {
    expect(
      codes(validateBookingDetails({ handover: 'drone', color: 'red' }, gear)),
    ).toEqual([
      'details.color:UNKNOWN_FIELD',
      'details.handover:INVALID_VALUE',
    ]);
    expect(
      codes(
        validateBookingDetails(
          { driverAge: 17, arrivalTime: '25:00', setupNeeded: 'yes' },
          vehicle,
        ),
      ),
    ).toEqual([
      'details.driverAge:OUT_OF_RANGE',
      'details.arrivalTime:INVALID_FORMAT',
      'details.setupNeeded:INVALID_TYPE',
    ]);
    expect(codes(validateBookingDetails({ driverAge: 30.5 }, vehicle))).toEqual(
      ['details.driverAge:INVALID_TYPE'],
    );
  });
});

describe('displayBookingAnswer', () => {
  it('shows option labels and yes/no', () => {
    expect(displayBookingAnswer('pickup', gear[0])).toBe('I’ll pick it up');
    expect(displayBookingAnswer(true, vehicle[2])).toBe('Yes');
    expect(displayBookingAnswer(30, vehicle[0])).toBe('30');
  });
});
