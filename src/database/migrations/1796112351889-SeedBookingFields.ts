import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * What renters answer when booking, per category (data, like category attributes). Each kind of
 * rental asks for different information: driver details for vehicles, guests for stays,
 * passengers for boats, the business for commercial spaces, the venue for event equipment, and
 * pick-up or delivery for gear. Contact details (name, phone, email) are asked for every booking
 * and are not listed here.
 */

interface Option {
  value: string;
  label: string;
}

interface Field {
  key: string;
  section: string;
  label: string;
  type: 'TEXT' | 'NUMBER' | 'SELECT' | 'BOOLEAN' | 'TIME';
  required?: boolean;
  requiredWhen?: { key: string; value: string | boolean };
  options?: Option[];
  min?: number;
  max?: number;
  placeholder?: string;
  help?: string;
}

const LICENSE_COUNTRIES: Option[] = [
  { value: 'PH', label: 'Philippines' },
  { value: 'US', label: 'United States' },
  { value: 'AU', label: 'Australia' },
  { value: 'CA', label: 'Canada' },
  { value: 'GB', label: 'United Kingdom' },
  { value: 'JP', label: 'Japan' },
  { value: 'KR', label: 'South Korea' },
  { value: 'CN', label: 'China' },
  { value: 'SG', label: 'Singapore' },
  { value: 'MY', label: 'Malaysia' },
  { value: 'OTHER', label: 'Other country' },
];

const VEHICLE: Field[] = [
  {
    key: 'driverGivenNames',
    section: 'Driver details',
    label: 'Given names',
    type: 'TEXT',
    required: true,
    max: 60,
    placeholder: 'As on the driver’s license',
  },
  {
    key: 'driverSurname',
    section: 'Driver details',
    label: 'Surname',
    type: 'TEXT',
    required: true,
    max: 60,
  },
  {
    key: 'driverAge',
    section: 'Driver details',
    label: 'Driver age',
    type: 'NUMBER',
    required: true,
    min: 18,
    max: 99,
  },
  {
    key: 'licenseCountry',
    section: 'Driver details',
    label: 'Driver’s license issuing country',
    type: 'SELECT',
    required: true,
    options: LICENSE_COUNTRIES,
  },
  {
    key: 'flightNumber',
    section: 'Flight number',
    label: 'Flight number',
    type: 'TEXT',
    max: 12,
    placeholder: 'e.g. PR 1845',
    help: 'If you arrive by plane. With a connecting flight, give your final flight. If it is delayed, the owner can hold your booking.',
  },
];

const BOAT: Field[] = [
  {
    key: 'passengers',
    section: 'Trip details',
    label: 'Passengers',
    type: 'NUMBER',
    required: true,
    min: 1,
    max: 300,
  },
  {
    key: 'boatingExperience',
    section: 'Trip details',
    label: 'Boating experience',
    type: 'SELECT',
    required: true,
    options: [
      { value: 'none', label: 'None – I need the operator' },
      { value: 'some', label: 'Some experience' },
      { value: 'licensed', label: 'Licensed operator' },
    ],
  },
  {
    key: 'meetingPoint',
    section: 'Trip details',
    label: 'Preferred meeting point',
    type: 'TEXT',
    max: 120,
    placeholder: 'e.g. Mactan Port',
  },
];

const STAY: Field[] = [
  {
    key: 'adults',
    section: 'Guests',
    label: 'Adults',
    type: 'NUMBER',
    required: true,
    min: 1,
    max: 30,
  },
  {
    key: 'children',
    section: 'Guests',
    label: 'Children',
    type: 'NUMBER',
    min: 0,
    max: 20,
  },
  {
    key: 'arrivalTime',
    section: 'Arrival',
    label: 'Estimated arrival time',
    type: 'TIME',
    help: 'Helps the owner prepare your check-in.',
  },
  {
    key: 'tripPurpose',
    section: 'Arrival',
    label: 'Purpose of stay',
    type: 'SELECT',
    options: [
      { value: 'leisure', label: 'Leisure' },
      { value: 'work', label: 'Work' },
      { value: 'family', label: 'Family visit' },
      { value: 'other', label: 'Other' },
    ],
  },
];

const LEASE: Field[] = [
  {
    key: 'businessName',
    section: 'Your business',
    label: 'Business name',
    type: 'TEXT',
    max: 100,
    placeholder: 'Leave empty if personal',
  },
  {
    key: 'intendedUse',
    section: 'Your business',
    label: 'Intended use',
    type: 'TEXT',
    required: true,
    max: 200,
    placeholder: 'e.g. Café, office, storage',
  },
  {
    key: 'occupants',
    section: 'Your business',
    label: 'People on site',
    type: 'NUMBER',
    min: 1,
    max: 500,
  },
];

const EVENT: Field[] = [
  {
    key: 'eventType',
    section: 'Event details',
    label: 'Event type',
    type: 'SELECT',
    required: true,
    options: [
      { value: 'wedding', label: 'Wedding' },
      { value: 'birthday', label: 'Birthday' },
      { value: 'debut', label: 'Debut' },
      { value: 'christening', label: 'Christening' },
      { value: 'corporate', label: 'Corporate event' },
      { value: 'other', label: 'Other' },
    ],
  },
  {
    key: 'guestCount',
    section: 'Event details',
    label: 'Number of guests',
    type: 'NUMBER',
    required: true,
    min: 1,
    max: 5000,
  },
  {
    key: 'venueAddress',
    section: 'Event details',
    label: 'Venue address',
    type: 'TEXT',
    required: true,
    max: 200,
    placeholder: 'Where the items are used',
  },
  {
    key: 'setupNeeded',
    section: 'Event details',
    label: 'I need help with set-up',
    type: 'BOOLEAN',
  },
];

const GEAR: Field[] = [
  {
    key: 'handover',
    section: 'Pick-up or delivery',
    label: 'How you get it',
    type: 'SELECT',
    required: true,
    options: [
      { value: 'pickup', label: 'I’ll pick it up' },
      { value: 'delivery', label: 'Deliver it to me' },
    ],
  },
  {
    key: 'deliveryAddress',
    section: 'Pick-up or delivery',
    label: 'Delivery address',
    type: 'TEXT',
    requiredWhen: { key: 'handover', value: 'delivery' },
    max: 200,
    help: 'Needed for delivery. Delivery fees, if any, are listed in the price.',
  },
  {
    key: 'intendedUse',
    section: 'Pick-up or delivery',
    label: 'What will you use it for?',
    type: 'TEXT',
    max: 200,
    placeholder: 'Optional – helps the owner advise you',
  },
];

const BY_CATEGORY: Record<string, Field[]> = {
  'cars-and-vehicles': VEHICLE,
  'motorcycles-and-scooters': VEHICLE,
  'boats-and-watercraft': BOAT,
  'houses-and-apartments': STAY,
  'rooms-and-boarding-houses': STAY,
  'commercial-properties': LEASE,
  'event-equipment': EVENT,
  'party-supplies': EVENT,
  'gadgets-and-electronics': GEAR,
  'computers-and-laptops': GEAR,
  'cameras-and-photography': GEAR,
  'tools-and-construction': GEAR,
  'furniture-and-appliances': GEAR,
  'sports-and-outdoors': GEAR,
  'musical-instruments': GEAR,
  'other-rentals': GEAR,
};

export class SeedBookingFields1796112351889 implements MigrationInterface {
  name = 'SeedBookingFields1796112351889';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [slug, fields] of Object.entries(BY_CATEGORY)) {
      for (const [index, field] of fields.entries()) {
        await queryRunner.query(
          `INSERT INTO "category_booking_fields"
             ("category_id", "key", "section", "label", "type", "is_required", "required_when",
              "options", "min", "max", "placeholder", "help", "sort_order")
           SELECT "id", $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
           FROM "categories" WHERE "slug" = $1 AND "parent_id" IS NULL
           ON CONFLICT ("category_id", "key") DO NOTHING`,
          [
            slug,
            field.key,
            field.section,
            field.label,
            field.type,
            field.required ?? false,
            field.requiredWhen ? JSON.stringify(field.requiredWhen) : null,
            field.options ? JSON.stringify(field.options) : null,
            field.min ?? null,
            field.max ?? null,
            field.placeholder ?? null,
            field.help ?? null,
            index,
          ],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "category_booking_fields" WHERE "category_id" IN (SELECT "id" FROM "categories" WHERE "slug" = ANY($1))`,
      [Object.keys(BY_CATEGORY)],
    );
  }
}
