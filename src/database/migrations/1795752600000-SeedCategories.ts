import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Platform data (research R13, data-model.md "Initial categories"): the 16 master-spec
 * categories, subcategories and their attribute definitions. Exists in every environment; admins
 * edit it later through the admin feature. IDs are fixed so other data and links can rely on them.
 */

type AttrType =
  'SINGLE_SELECT' | 'MULTI_SELECT' | 'NUMBER' | 'BOOLEAN' | 'TEXT';

interface AttrSeed {
  key: string;
  label: string;
  type: AttrType;
  options?: [string, string][];
  unit?: string;
  filterable?: boolean;
  card?: boolean;
}

interface CategorySeed {
  id: string;
  slug: string;
  name: string;
  icon: string;
  description: string;
  attributes: AttrSeed[];
  subcategories?: { id: string; slug: string; name: string; icon: string }[];
}

const condition: AttrSeed = {
  key: 'condition',
  label: 'Condition',
  type: 'SINGLE_SELECT',
  options: [
    ['new', 'New'],
    ['like-new', 'Like new'],
    ['good', 'Good'],
    ['fair', 'Fair'],
  ],
  filterable: true,
};

const id = (group: 1 | 2, n: number) =>
  `a${group}000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const CATEGORY_SEED: CategorySeed[] = [
  {
    id: id(1, 1),
    slug: 'cars-and-vehicles',
    name: 'Cars and Vehicles',
    icon: 'car',
    description:
      'Sedans, SUVs, vans and pickups for city trips, family outings and business.',
    subcategories: [
      { id: id(2, 1), slug: 'cars-sedan', name: 'Sedan', icon: 'car' },
      { id: id(2, 2), slug: 'cars-hatchback', name: 'Hatchback', icon: 'car' },
      { id: id(2, 3), slug: 'cars-suv', name: 'SUV', icon: 'car' },
      { id: id(2, 4), slug: 'cars-mpv', name: 'MPV', icon: 'car' },
      { id: id(2, 5), slug: 'cars-pickup', name: 'Pickup', icon: 'truck' },
      { id: id(2, 6), slug: 'cars-van', name: 'Van', icon: 'truck' },
    ],
    attributes: [
      { key: 'year', label: 'Year', type: 'NUMBER', card: true },
      {
        key: 'transmission',
        label: 'Transmission',
        type: 'SINGLE_SELECT',
        options: [
          ['automatic', 'Automatic'],
          ['manual', 'Manual'],
        ],
        filterable: true,
        card: true,
      },
      {
        key: 'fuel',
        label: 'Fuel',
        type: 'SINGLE_SELECT',
        options: [
          ['gasoline', 'Gasoline'],
          ['diesel', 'Diesel'],
          ['hybrid', 'Hybrid'],
          ['electric', 'Electric'],
        ],
        filterable: true,
      },
      {
        key: 'seats',
        label: 'Seats',
        type: 'NUMBER',
        unit: 'seats',
        filterable: true,
        card: true,
      },
      {
        key: 'withDriver',
        label: 'Driver available',
        type: 'BOOLEAN',
        filterable: true,
      },
    ],
  },
  {
    id: id(1, 2),
    slug: 'motorcycles-and-scooters',
    name: 'Motorcycles and Scooters',
    icon: 'scooter',
    description: 'Scooters and motorcycles to beat the traffic.',
    subcategories: [
      {
        id: id(2, 7),
        slug: 'motorcycles-scooter',
        name: 'Scooter',
        icon: 'scooter',
      },
      {
        id: id(2, 8),
        slug: 'motorcycles-motorcycle',
        name: 'Motorcycle',
        icon: 'scooter',
      },
    ],
    attributes: [
      {
        key: 'engineCc',
        label: 'Engine',
        type: 'NUMBER',
        unit: 'cc',
        filterable: true,
        card: true,
      },
      {
        key: 'transmission',
        label: 'Transmission',
        type: 'SINGLE_SELECT',
        options: [
          ['automatic', 'Automatic'],
          ['manual', 'Manual'],
        ],
        filterable: true,
        card: true,
      },
      {
        key: 'helmets',
        label: 'Helmets included',
        type: 'NUMBER',
        unit: 'helmets',
      },
    ],
  },
  {
    id: id(1, 3),
    slug: 'houses-and-apartments',
    name: 'Houses and Apartments',
    icon: 'home',
    description: 'Condos, apartments and houses for short or long stays.',
    attributes: [
      {
        key: 'bedrooms',
        label: 'Bedrooms',
        type: 'NUMBER',
        unit: 'bedrooms',
        filterable: true,
        card: true,
      },
      {
        key: 'bathrooms',
        label: 'Bathrooms',
        type: 'NUMBER',
        unit: 'baths',
        filterable: true,
        card: true,
      },
      {
        key: 'floorArea',
        label: 'Floor area',
        type: 'NUMBER',
        unit: 'm²',
        card: true,
      },
      {
        key: 'furnished',
        label: 'Furnishing',
        type: 'SINGLE_SELECT',
        options: [
          ['furnished', 'Furnished'],
          ['semi-furnished', 'Semi-furnished'],
          ['unfurnished', 'Unfurnished'],
        ],
        filterable: true,
      },
      {
        key: 'amenities',
        label: 'Amenities',
        type: 'MULTI_SELECT',
        options: [
          ['wifi', 'Wi-Fi'],
          ['aircon', 'Air conditioning'],
          ['parking', 'Parking'],
          ['pool', 'Pool'],
          ['kitchen', 'Kitchen'],
        ],
        filterable: true,
      },
    ],
  },
  {
    id: id(1, 4),
    slug: 'rooms-and-boarding-houses',
    name: 'Rooms and Boarding Houses',
    icon: 'bed',
    description:
      'Private rooms, shared rooms and bedspaces for students and workers.',
    attributes: [
      {
        key: 'roomType',
        label: 'Room type',
        type: 'SINGLE_SELECT',
        options: [
          ['private', 'Private room'],
          ['shared', 'Shared room'],
          ['bedspace', 'Bedspace'],
        ],
        filterable: true,
        card: true,
      },
      {
        key: 'aircon',
        label: 'Air conditioning',
        type: 'BOOLEAN',
        filterable: true,
      },
      { key: 'wifi', label: 'Wi-Fi', type: 'BOOLEAN', filterable: true },
      {
        key: 'floorArea',
        label: 'Floor area',
        type: 'NUMBER',
        unit: 'm²',
        card: true,
      },
    ],
  },
  {
    id: id(1, 5),
    slug: 'commercial-properties',
    name: 'Commercial Properties',
    icon: 'building',
    description: 'Offices, retail spaces, warehouses and event venues.',
    attributes: [
      {
        key: 'propertyType',
        label: 'Property type',
        type: 'SINGLE_SELECT',
        options: [
          ['office', 'Office'],
          ['retail', 'Retail space'],
          ['warehouse', 'Warehouse'],
          ['event-space', 'Event space'],
        ],
        filterable: true,
        card: true,
      },
      {
        key: 'floorArea',
        label: 'Floor area',
        type: 'NUMBER',
        unit: 'm²',
        filterable: true,
        card: true,
      },
      {
        key: 'parkingSlots',
        label: 'Parking slots',
        type: 'NUMBER',
        unit: 'slots',
      },
    ],
  },
  {
    id: id(1, 6),
    slug: 'gadgets-and-electronics',
    name: 'Gadgets and Electronics',
    icon: 'device',
    description: 'Phones, tablets, consoles and projectors.',
    attributes: [
      {
        key: 'deviceType',
        label: 'Device type',
        type: 'SINGLE_SELECT',
        options: [
          ['phone', 'Phone'],
          ['tablet', 'Tablet'],
          ['console', 'Game console'],
          ['projector', 'Projector'],
          ['other', 'Other'],
        ],
        filterable: true,
        card: true,
      },
      { key: 'brand', label: 'Brand', type: 'TEXT', card: true },
      condition,
    ],
  },
  {
    id: id(1, 7),
    slug: 'computers-and-laptops',
    name: 'Computers and Laptops',
    icon: 'laptop',
    description: 'Laptops, desktops and monitors for work, school and editing.',
    attributes: [
      {
        key: 'deviceType',
        label: 'Device type',
        type: 'SINGLE_SELECT',
        options: [
          ['laptop', 'Laptop'],
          ['desktop', 'Desktop'],
          ['monitor', 'Monitor'],
        ],
        filterable: true,
        card: true,
      },
      {
        key: 'ramGb',
        label: 'Memory',
        type: 'NUMBER',
        unit: 'GB RAM',
        filterable: true,
        card: true,
      },
      { key: 'storageGb', label: 'Storage', type: 'NUMBER', unit: 'GB' },
      condition,
    ],
  },
  {
    id: id(1, 8),
    slug: 'cameras-and-photography',
    name: 'Cameras and Photography Equipment',
    icon: 'camera',
    description: 'Mirrorless cameras, drones, action cams and lenses.',
    attributes: [
      {
        key: 'cameraType',
        label: 'Camera type',
        type: 'SINGLE_SELECT',
        options: [
          ['mirrorless', 'Mirrorless'],
          ['dslr', 'DSLR'],
          ['drone', 'Drone'],
          ['action', 'Action camera'],
          ['cinema', 'Cinema camera'],
        ],
        filterable: true,
        card: true,
      },
      { key: 'sensor', label: 'Sensor', type: 'TEXT', card: true },
      condition,
    ],
  },
  {
    id: id(1, 9),
    slug: 'tools-and-construction',
    name: 'Tools and Construction Equipment',
    icon: 'tool',
    description: 'Power tools, generators, scaffolding and heavy equipment.',
    attributes: [
      {
        key: 'toolType',
        label: 'Tool type',
        type: 'SINGLE_SELECT',
        options: [
          ['power-tool', 'Power tool'],
          ['generator', 'Generator'],
          ['ladder-scaffold', 'Ladder / scaffold'],
          ['heavy-equipment', 'Heavy equipment'],
          ['hand-tool', 'Hand tool'],
        ],
        filterable: true,
        card: true,
      },
      { key: 'powerW', label: 'Power', type: 'NUMBER', unit: 'W', card: true },
      condition,
    ],
  },
  {
    id: id(1, 10),
    slug: 'furniture-and-appliances',
    name: 'Furniture and Appliances',
    icon: 'sofa',
    description: 'Sofas, tables, beds and home appliances.',
    attributes: [
      {
        key: 'itemType',
        label: 'Item type',
        type: 'SINGLE_SELECT',
        options: [
          ['seating', 'Seating'],
          ['tables', 'Tables'],
          ['appliance', 'Appliance'],
          ['bedding', 'Beds and bedding'],
        ],
        filterable: true,
        card: true,
      },
      condition,
    ],
  },
  {
    id: id(1, 11),
    slug: 'sports-and-outdoors',
    name: 'Sports and Outdoor Equipment',
    icon: 'sport',
    description: 'Bikes, camping gear, fitness and water sports equipment.',
    attributes: [
      {
        key: 'activity',
        label: 'Activity',
        type: 'SINGLE_SELECT',
        options: [
          ['cycling', 'Cycling'],
          ['water-sports', 'Water sports'],
          ['camping', 'Camping'],
          ['fitness', 'Fitness'],
          ['golf', 'Golf'],
        ],
        filterable: true,
        card: true,
      },
      {
        key: 'capacity',
        label: 'Capacity',
        type: 'NUMBER',
        unit: 'people',
        card: true,
      },
      condition,
    ],
  },
  {
    id: id(1, 12),
    slug: 'event-equipment',
    name: 'Event Equipment',
    icon: 'speaker',
    description: 'Sound systems, lights, tents and stages for events.',
    attributes: [
      {
        key: 'equipmentType',
        label: 'Equipment type',
        type: 'SINGLE_SELECT',
        options: [
          ['sound', 'Sound system'],
          ['lighting', 'Lighting'],
          ['tent', 'Tent'],
          ['stage', 'Stage'],
          ['furniture', 'Event furniture'],
        ],
        filterable: true,
        card: true,
      },
      {
        key: 'capacity',
        label: 'Good for',
        type: 'NUMBER',
        unit: 'guests',
        filterable: true,
        card: true,
      },
      {
        key: 'deliveryIncluded',
        label: 'Delivery included',
        type: 'BOOLEAN',
        filterable: true,
      },
    ],
  },
  {
    id: id(1, 13),
    slug: 'party-supplies',
    name: 'Party Supplies',
    icon: 'party',
    description: 'Decorations, costumes, inflatables and tableware.',
    attributes: [
      {
        key: 'itemType',
        label: 'Item type',
        type: 'SINGLE_SELECT',
        options: [
          ['decorations', 'Decorations'],
          ['costumes', 'Costumes'],
          ['inflatables', 'Inflatables'],
          ['tableware', 'Tableware'],
        ],
        filterable: true,
        card: true,
      },
      condition,
    ],
  },
  {
    id: id(1, 14),
    slug: 'musical-instruments',
    name: 'Musical Instruments',
    icon: 'music',
    description: 'Guitars, keyboards, drums and amplifiers.',
    attributes: [
      {
        key: 'instrumentType',
        label: 'Instrument',
        type: 'SINGLE_SELECT',
        options: [
          ['guitar', 'Guitar'],
          ['keyboard', 'Keyboard'],
          ['drums', 'Drums'],
          ['amplifier', 'Amplifier'],
          ['wind', 'Wind instrument'],
          ['other', 'Other'],
        ],
        filterable: true,
        card: true,
      },
      condition,
    ],
  },
  {
    id: id(1, 15),
    slug: 'boats-and-watercraft',
    name: 'Boats and Watercraft',
    icon: 'boat',
    description: 'Kayaks, paddleboards, motorboats and island-hopping bancas.',
    attributes: [
      {
        key: 'boatType',
        label: 'Type',
        type: 'SINGLE_SELECT',
        options: [
          ['kayak', 'Kayak'],
          ['paddleboard', 'Paddleboard'],
          ['motorboat', 'Motorboat'],
          ['banca', 'Banca'],
          ['jet-ski', 'Jet ski'],
        ],
        filterable: true,
        card: true,
      },
      {
        key: 'capacity',
        label: 'Capacity',
        type: 'NUMBER',
        unit: 'people',
        filterable: true,
        card: true,
      },
      {
        key: 'withOperator',
        label: 'Operator included',
        type: 'BOOLEAN',
        filterable: true,
      },
    ],
  },
  {
    id: id(1, 16),
    slug: 'other-rentals',
    name: 'Other Rental Products',
    icon: 'box',
    description: 'Everything else you can rent on Rentivo.',
    attributes: [condition],
  },
];

export class SeedCategories1795752600000 implements MigrationInterface {
  name = 'SeedCategories1795752600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    let order = 0;
    for (const category of CATEGORY_SEED) {
      order += 10;
      await queryRunner.query(
        `INSERT INTO "categories" ("id", "parent_id", "slug", "name", "description", "icon_key", "sort_order", "is_active")
         VALUES ($1, NULL, $2, $3, $4, $5, $6, true)`,
        [
          category.id,
          category.slug,
          category.name,
          category.description,
          category.icon,
          order,
        ],
      );
      let subOrder = 0;
      for (const sub of category.subcategories ?? []) {
        subOrder += 10;
        await queryRunner.query(
          `INSERT INTO "categories" ("id", "parent_id", "slug", "name", "description", "icon_key", "sort_order", "is_active")
           VALUES ($1, $2, $3, $4, NULL, $5, $6, true)`,
          [sub.id, category.id, sub.slug, sub.name, sub.icon, subOrder],
        );
      }
      let attrOrder = 0;
      for (const attribute of category.attributes) {
        attrOrder += 10;
        await queryRunner.query(
          `INSERT INTO "category_attributes"
             ("category_id", "key", "label", "type", "options", "unit", "is_filterable", "show_on_card", "sort_order")
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)`,
          [
            category.id,
            attribute.key,
            attribute.label,
            attribute.type,
            attribute.options
              ? JSON.stringify(
                  attribute.options.map(([value, label]) => ({ value, label })),
                )
              : null,
            attribute.unit ?? null,
            attribute.filterable ?? false,
            attribute.card ?? false,
            attrOrder,
          ],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const ids = CATEGORY_SEED.flatMap((category) => [
      category.id,
      ...(category.subcategories ?? []).map((sub) => sub.id),
    ]);
    // Attribute definitions cascade; subcategories first because of the parent FK.
    await queryRunner.query(
      `DELETE FROM "categories" WHERE "id" = ANY($1::uuid[]) AND "parent_id" IS NOT NULL`,
      [ids],
    );
    await queryRunner.query(
      `DELETE FROM "categories" WHERE "id" = ANY($1::uuid[])`,
      [ids],
    );
  }
}
